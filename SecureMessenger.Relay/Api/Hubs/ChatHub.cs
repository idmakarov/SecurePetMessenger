using Microsoft.AspNetCore.SignalR;

public class ChatHub(InMemoryRelayStore state, ILogger<ChatHub> logger) : Hub
{
    public override Task OnConnectedAsync()
    {
        var userId = Context.UserIdentifier!;
        state.AddConnection(userId, Context.ConnectionId);
        logger.LogInformation("Пользователь {UserId} подключился ({ConnId})", userId, Context.ConnectionId);
        return base.OnConnectedAsync();
    }

    public override Task OnDisconnectedAsync(Exception? exception)
    {
        var userId = Context.UserIdentifier!;
        if (state.IsUserOnline(userId))
        {
            state.RemoveConnection(userId, Context.ConnectionId);
        }

        logger.LogInformation("Пользователь {UserId} отключился", userId);
        return base.OnDisconnectedAsync(exception);
    }

    // Клиент вызывает этот метод для отправки зашифрованного сообщения
    public async Task<DeliveryAck> SendMessage(EncryptedPacket incoming)
    {
        var senderId = Context.UserIdentifier!;

        // Принудительно проставляем SenderId из JWT, чтобы исключить подмену отправителя
        var sanitizedPacket = incoming with
        {
            SenderId = senderId,
            TimestampUnixMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()
        };

        var isRecipientOnline = state.IsUserOnline(incoming.RecipientId);

        if (isRecipientOnline)
        {
            // Мгновенно отправляем пакет всем активным устройствам получателя
            await Clients.User(incoming.RecipientId).SendAsync("ReceiveMessage", sanitizedPacket);
            return new DeliveryAck(sanitizedPacket.MessageId, "DeliveredOnline");
        }

        // Задел под Модуль 3 (Valkey): если получатель оффлайн, здесь мы положим пакет в очередь
        logger.LogWarning("Получатель {RecipientId} оффлайн. Пакет {MsgId} ждет очереди (Модуль 3).",
            incoming.RecipientId, sanitizedPacket.MessageId);

        return new DeliveryAck(sanitizedPacket.MessageId, "RecipientOffline");
    }
}
