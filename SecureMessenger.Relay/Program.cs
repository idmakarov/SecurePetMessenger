using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using SecureMessenger.Relay.Application.Services;
using SecureMessenger.Relay.Infrastructure.Security;

var builder = WebApplication.CreateBuilder(args);

// Читаем секретный ключ из User Secrets или переменной окружения Jwt__SecretKey
var rawSecret = builder.Configuration["Jwt:SecretKey"];
if (string.IsNullOrWhiteSpace(rawSecret) || Encoding.UTF8.GetByteCount(rawSecret) is not >= 32)
{
    throw new InvalidOperationException(
        "Не задан Jwt:SecretKey (минимум 32 байта). Укажите его через 'dotnet user-secrets set \"Jwt:SecretKey\" \"...\"' или переменную окружения Jwt__SecretKey."
    );
}

var jwtSecretKey = Encoding.UTF8.GetBytes(rawSecret);

// Настройка JWT-аутентификации (включая передачу токена для SignalR через query string)
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = false,
            ValidateAudience = false,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(jwtSecretKey)
        };

        // SignalR в браузере передает JWT в query-параметре ?access_token=... при WebSocket-рукопожатии
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var accessToken = context.Request.Query["access_token"];
                var path = context.HttpContext.Request.Path;
                if (!string.IsNullOrEmpty(accessToken) && path.StartsWithSegments("/hubs/chat"))
                {
                    context.Token = accessToken;
                }
                return Task.CompletedTask;
            }
        };
    });

builder.Services.AddAuthorization();
builder.Services.AddSignalR();

// Разрешаем CORS для локального Vite-фронтенда
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.WithOrigins("http://localhost:5173")
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials();
    });
});

// Регистрируем наши потокобезопасные хранилища в памяти
builder.Services.AddSingleton<IRelayStore, InMemoryRelayStore>();
builder.Services.AddSingleton<ICryptoVerifier, EcdsaCryptoVerifier>();
builder.Services.AddSingleton<ITokenGenerator>(_ => new JwtTokenGenerator(jwtSecretKey));
builder.Services.AddScoped<AuthService>();

var app = builder.Build();

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();

app.MapAuthEndpoints();
app.MapUserEndpoints();
app.MapHubEndpoints();

app.Run();
