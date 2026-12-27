public record PendingChallenge(string Nonce, string EncryptionPubKey, string SigningPubKey, DateTimeOffset ExpiresAt);
