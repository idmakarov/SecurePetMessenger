public interface ICryptoVerifier
{
    string ComputeUserId(string spkiBase64);
    bool VerifyEcdsaSignature(string spkiBase64, string nonceBase64, string signatureBase64);
}
