public static class HubEndpoints
{
    public static void MapHubEndpoints(this IEndpointRouteBuilder app)
    {
        // ==========================================
        // SignalR Hub: Маршрутизация зашифрованных пакетов
        // ==========================================
        app.MapHub<ChatHub>("/hubs/chat").RequireAuthorization();
    }
}
