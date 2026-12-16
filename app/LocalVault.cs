// NightDesk helper. DPAPI is always scoped to the current Windows account.
// Only anonymous pipes carry the payload. This program never prompts or writes a file.
using System;
using System.IO;
using System.Text;
using System.Security.Cryptography;
using System.Runtime.InteropServices;
using System.Reflection;
[assembly: AssemblyVersion("0.3.2.0")]
internal static class LocalVault {
    [DllImport("kernel32.dll")] static extern IntPtr GetStdHandle(int id);
    [DllImport("kernel32.dll")] static extern uint GetFileType(IntPtr handle);
    static readonly byte[] Purpose = Encoding.UTF8.GetBytes("NightDesk/settings/current-user/v1");
    static int Main(string[] args) {
        if(args.Length!=1 || (args[0]!="seal" && args[0]!="open"))return 2;
        if(GetFileType(GetStdHandle(-10))!=3 || GetFileType(GetStdHandle(-11))!=3)return 2;
        byte[] buffer=new byte[65537],src=null,dest=null;
        try {
            int size=0,n;
            using(var input=Console.OpenStandardInput()){
                while(size<buffer.Length && (n=input.Read(buffer,size,buffer.Length-size))>0)size+=n;
            }
            if(size==0||size>=buffer.Length)return 3;
            src=new byte[size];Buffer.BlockCopy(buffer,0,src,0,size);
            dest=args[0]=="seal"
                ? ProtectedData.Protect(src,Purpose,DataProtectionScope.CurrentUser)
                : ProtectedData.Unprotect(src,Purpose,DataProtectionScope.CurrentUser);
            using(var output=Console.OpenStandardOutput()){
                output.Write(dest,0,dest.Length);output.Flush();
            }
            return 0;
        } catch {return 4;}
        finally {
            Array.Clear(buffer,0,buffer.Length);
            if(src!=null)Array.Clear(src,0,src.Length);
            if(dest!=null)Array.Clear(dest,0,dest.Length);
        }
    }
}
