using System.Collections.Concurrent;

public interface IRelayStore
{
    // Работа с Challenge-Response при входе
    void SaveChallenge(string userId, PendingChallenge challenge);
    PendingChallenge? TakeChallenge(string userId);

    // Публичный реестр пользователей
    void SaveUser(UserIdentity user);
    UserIdentity? GetUser(string userId);

    // Трекинг активных SignalR-подключений
    void AddConnection(string userId, string connectionId);
    void RemoveConnection(string userId, string connectionId);
    bool IsUserOnline(string userId);
}
