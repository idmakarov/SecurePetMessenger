using SecureMessenger.Relay.Application.Services;

public static class AuthEndpoints
{
    public static IEndpointRouteBuilder MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/auth");
        
        group.MapPost("/challenge", (ChallengeRequest req, AuthService authService) =>
        {
            var response = authService.CreateChallenge(req);
            return response is not null
                ? Results.Ok(response)
                : Results.BadRequest(new { error = "UserId не соответствует публичному ключу" });
        });

        group.MapPost("/verify", (VerifyRequest req, AuthService authService) =>
        {
            var response = authService.VerifyAndIssueToken(req);
            return response is not null
                ? Results.Ok(response)
                : Results.Unauthorized();
        });

        return app;
    }
}
