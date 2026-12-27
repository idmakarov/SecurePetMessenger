using System.Security.Cryptography;

namespace SecureMessenger.Relay.Application.Services;

public class AuthService(
    IRelayStore store,
    ICryptoVerifier cryptoVerifier,
    ITokenGenerator tokenGenerator)
{
    public ChallengeResponse? CreateChallenge(ChallengeRequest request)
    {
        var expectedUserId = cryptoVerifier.ComputeUserId(request.SigningPubKey);
        if (!string.Equals(expectedUserId, request.UserId, StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        var nonceBase64 = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
        var challenge = new PendingChallenge(
            nonceBase64,
            request.EncryptionPubKey,
            request.SigningPubKey,
            DateTimeOffset.UtcNow.AddMinutes(2)
        );

        store.SaveChallenge(request.UserId, challenge);
        return new ChallengeResponse(nonceBase64);
    }

    public VerifyResponse? VerifyAndIssueToken(VerifyRequest request)
    {
        var challenge = store.TakeChallenge(request.UserId);
        if (challenge is null || DateTimeOffset.UtcNow > challenge.ExpiresAt)
        {
            return null;
        }

        var isValid = cryptoVerifier.VerifyEcdsaSignature(
            challenge.SigningPubKey,
            challenge.Nonce,
            request.Signature
        );

        if (!isValid)
        {
            return null;
        }

        store.SaveUser(new UserIdentity(
            request.UserId,
            challenge.EncryptionPubKey,
            challenge.SigningPubKey
        ));

        var jwt = tokenGenerator.GenerateToken(request.UserId);
        return new VerifyResponse(jwt, request.UserId);
    }
}
