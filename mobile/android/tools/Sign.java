import com.android.apksig.ApkSigner;
import com.android.apksig.ApkVerifier;
import java.io.*;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.Arrays;
import java.util.Collections;

public final class Sign {
    public static void main(String[] args) throws Exception {
        char[] pwd=System.getenv("ND_SIGN_PASSWORD").toCharArray();
        KeyStore keys=KeyStore.getInstance("PKCS12");
        try(InputStream in=new FileInputStream(args[0])){keys.load(in,pwd);}
        PrivateKey key=(PrivateKey)keys.getKey("preview",pwd);
        Arrays.fill(pwd,'\0');
        X509Certificate cert=(X509Certificate)keys.getCertificate("preview");
        ApkSigner.SignerConfig signer=new ApkSigner.SignerConfig.Builder("preview",key,Collections.singletonList(cert)).build();
        File out=new File(args[2]);
        new ApkSigner.Builder(Collections.singletonList(signer)).setMinSdkVersion(29)
            .setInputApk(new File(args[1])).setOutputApk(out).setAlignmentPreserved(false)
            .setV1SigningEnabled(false).setV2SigningEnabled(true).setV3SigningEnabled(true)
            .setV4SigningEnabled(false).build().sign();
        ApkVerifier.Result result=new ApkVerifier.Builder(out).setMinCheckedPlatformVersion(24).build().verify();
        if(!result.isVerified()||!result.isVerifiedUsingV2Scheme()||!result.isVerifiedUsingV3Scheme()
               ||!result.getSignerCertificates().contains(cert))throw new IOException("APK verification failed "+result.getErrors());
        System.out.println("APK verified v2, v3. Android 10+.");
    }
}
