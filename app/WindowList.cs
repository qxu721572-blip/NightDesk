// On explicit request, return platform hints only. Windows still owns capture consent.
using System;
using System.Text;
using System.Diagnostics;
using System.Collections.Generic;
using System.Runtime.InteropServices;

class WindowList {
    delegate bool Callback(IntPtr window, IntPtr parameter);
    [DllImport("user32.dll")] static extern bool EnumWindows(Callback call, IntPtr parameter);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out int id);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder text, int size);

    static int Main(){
        var hints = new HashSet<string>();
        bool ok = EnumWindows(delegate(IntPtr window, IntPtr unused) {
            if(!IsWindowVisible(window)) return true;
            var title = new StringBuilder(256);
            if(GetWindowText(window,title,title.Capacity)==0) return true;
            int id;
            GetWindowThreadProcessId(window,out id);
            string app;
            try{using(var p=Process.GetProcessById(id)){app=p.ProcessName.ToLowerInvariant();}}
            catch(ArgumentException){return true;}
            catch(InvalidOperationException){return true;}
            catch(System.ComponentModel.Win32Exception){return true;}
            string t=title.ToString();
            string platform=null;
            if(app=="直播伴侣" || app=="douyinlivestudio" || app=="douyinlive" || app=="livehime_douyin" || t.Contains("抖音直播伴侣") || t.StartsWith("直播伴侣")) platform="douyin";
            else if(app=="livehime" || app=="blivelivehime" || app=="bililive" || t.Contains("直播姬")) platform="bilibili";
            else if(t.Contains("视频号助手") || t.Contains("视频号直播") || t.Contains("微信直播") || (t.Contains("互动消息") && (app.StartsWith("wechat") || app.StartsWith("weixin")))) platform="wechat";
            if(platform!=null) hints.Add(platform+":"+(t.Contains("互动消息")||t.Contains("弹幕")||t.Contains("公屏")?"chat":"main"));
            return true;
        },IntPtr.Zero);
        if(!ok)return 1;
        Console.WriteLine(string.Join(",",hints));
        return 0;
    }
}
