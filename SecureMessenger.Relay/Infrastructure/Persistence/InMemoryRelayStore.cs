using System.Collections.Concurrent;

public class InMemoryRelayStore : IRelayStore
{
    private readonly ConcurrentDictionary<string, PendingChallenge> _challenges = new();
    private readonly ConcurrentDictionary<string, UserIdentity> _users = new();
    private readonly ConcurrentDictionary<string, HashSet<string>> _connections = new();

    public void SaveChallenge(string userId, PendingChallenge challenge)
    {
        _challenges[userId] = challenge;
    }

    public PendingChallenge? TakeChallenge(string userId)
    {
        return _challenges.TryRemove(userId, out var challenge) ? challenge : null;
    }

    public void SaveUser(UserIdentity user)
    {
        _users[user.UserId] = user;
    }

    public UserIdentity? GetUser(string userId)
    {
        return _users.TryGetValue(userId, out var user) ? user : null;
    }

    public void AddConnection(string userId, string connectionId)
    {
        _connections.AddOrUpdate(
            userId,
            _ => [connectionId],
            (_, set) =>
            {
                lock (set) set.Add(connectionId);
                return set;
            });
    }

    public void RemoveConnection(string userId, string connectionId)
    {
        if (!_connections.TryGetValue(userId, out var set)) return;

        lock (set)
        {
            set.Remove(connectionId);
            if (set.Count == 0)
            {
                _connections.TryRemove(userId, out _);
            }
        }
    }

    public bool IsUserOnline(string userId)
    {
        return _connections.ContainsKey(userId);
    }
}
