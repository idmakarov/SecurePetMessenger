public static class UserEndpoints
{
    public static void MapUserEndpoints(this IEndpointRouteBuilder app)
    {
        // Поиск публичных ключей собеседника по UserId (для начала E2EE-чата)
        app.MapGet("/api/users/{userId}", (string userId, IRelayStore state) =>
        {
            var user = state.GetUser(userId);
            return user is not null
                ? Results.Ok(user)
                : Results.NotFound(new { error = "Пользователь не найден" });
        }).RequireAuthorization();
    }
}
