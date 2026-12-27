public record EncryptedPacket(
    string MessageId,
    string SenderId,
    string RecipientId,
    string Iv,
    string Ciphertext,
    long TimestampUnixMs
);
