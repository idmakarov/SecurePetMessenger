using System.Security.Cryptography;

public class EcdsaCryptoVerifier : ICryptoVerifier
{
    public string ComputeUserId(string spkiBase64)
    {
        var spkiBytes = Convert.FromBase64String(spkiBase64);
        var hashBytes = SHA256.HashData(spkiBytes);
        return Convert.ToHexString(hashBytes).ToLowerInvariant()[..16];
    }

    public bool VerifyEcdsaSignature(string spkiBase64, string nonceBase64, string signatureBase64)
    {
        try
        {
            var spkiBytes = Convert.FromBase64String(spkiBase64);
            var dataBytes = Convert.FromBase64String(nonceBase64);
            var sigBytes = Convert.FromBase64String(signatureBase64);

            using var ecdsa = ECDsa.Create();
            ecdsa.ImportSubjectPublicKeyInfo(spkiBytes, out _);

            // Web Crypto API возвращает подпись ECDSA в формате IEEE P1363 (r || s)
            return ecdsa.VerifyData(dataBytes, sigBytes, HashAlgorithmName.SHA256, DSASignatureFormat.IeeeP1363FixedFieldConcatenation);
        }
        catch
        {
            return false;
        }
    }
}
