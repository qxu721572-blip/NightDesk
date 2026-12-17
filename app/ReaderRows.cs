// One local protocol for both OCR engines. Never return a speaker name with chat text.
using System;
using System.Text;
using System.Text.RegularExpressions;
using System.IO;
using System.Drawing;
using System.Security.Cryptography;
using System.Collections.Generic;

internal sealed class ReaderRows {
    const int Max=3200000;
    static readonly Regex Line=new Regex(@"^\s*([^:：\s]{1,36})[:：]\s*(.{1,120})$",RegexOptions.CultureInvariant);
    // Never infer a gift from a viewer's message. Only count-marked system rows qualify.
    static readonly Regex Gift=new Regex(@"^[^:：\s]{1,32}?(?:送出了?|赠送了?|投喂了?)([\u3400-\u9fffA-Za-z0-9·]{1,16})[×xX✕]([1-9]\d{0,4})$",RegexOptions.CultureInvariant);
    static readonly Regex Notice=new Regex(@"(消息来源|地址栏|127\.0\.0\.1|直播时间|延迟|帧率|码率|^CPU:|^GPU:|系统|欢迎来|直播伴侣|消息区|管理员提示|官方提示|直播助手|直播间公告|抖音严禁|违规|严禁|理性消费|点击关注|合规提醒|赠送礼物)");
    // Windows OCR can split 你 into two words in greetings and direct questions.
    // Do not rewrite arbitrary sentences or infer a greeting from a single glyph.
    static readonly Regex SplitCharacters=new Regex(@"^(?:亻尔|你)(?:好|女子)(?:啊|日阿|呀|吗)?[。!！?？~～]*$");
    static readonly Regex Arrival=new Regex(@"^([^:：\s]{1,36}?)(?:进入了?直播间|加入了?直播间|来到了?直播间|来了)[!！]?$",RegexOptions.CultureInvariant);
    readonly List<string> rows=new List<string>();
    static readonly HMACSHA256 Salt=new HMACSHA256();
    static readonly bool PermitName=Array.IndexOf(Environment.GetCommandLineArgs(),"--names")>=0;
    int lineCount;
    public int Count {get{return rows.Count;}}
    public void Add(string line,double top,double bottom,int h){
        lineCount++;
        var txt=Regex.Replace(line.Normalize(NormalizationForm.FormKC),@"\s+","");
        if(Notice.IsMatch(txt))return;
        var match=Line.Match(txt);
        if(!match.Success){
            var gift=Gift.Match(txt);
            if(gift.Success){
                rows.Add("gift\t"+gift.Groups[1].Value+"\t"+gift.Groups[2].Value);
                return;
            }
            var arrival=Arrival.Match(txt);
            if(arrival.Success){
                string who=arrival.Groups[1].Value;
                string id=Convert.ToBase64String(Salt.ComputeHash(Encoding.UTF8.GetBytes(who)),0,12);
                rows.Add("join\t"+id+"\t"+(PermitName&&Regex.IsMatch(who,@"^[\u4e00-\u9fff]{2}$")?who:""));
            }
            return;
        }
        var comment=match.Groups[2].Value.Trim();
        if(comment.StartsWith("亻尔是",StringComparison.Ordinal))comment="你"+comment.Substring(2);
        if(SplitCharacters.IsMatch(comment))comment=comment.Replace("亻尔","你").Replace("女子","好").Replace("日阿","啊");
        if(comment.Length==0||Regex.IsMatch(comment,@"^[-:.\d\s/%]+(?:[a-zA-Z%/]+)?$")&&Regex.IsMatch(match.Groups[1].Value,@"^(?:[0-9]+|CPU|GPU|FPS|网络|推流|码率)$",RegexOptions.IgnoreCase))return;
        rows.Add((int)(1000*top/h)+","+(int)(1000*bottom/h)+"\t"+comment);
    }
    public static void Serve(Action<Bitmap,ReaderRows> read){
        using(var input=new BinaryReader(Console.OpenStandardInput())){
            for(;;){
                int length=input.ReadInt32();
                if(length<=0||length>Max)return;
                var data=input.ReadBytes(length);
                if(data.Length!=length)return;
                using(var ms=new MemoryStream(data))
                using(var source=new Bitmap(ms)){
                    if(source.Width<60||source.Height<22||source.Width>1800||source.Height>2000)return;
                    var result=new ReaderRows();
                    read(source,result);
                    Console.WriteLine("OK "+result.lineCount+" "+Convert.ToBase64String(Encoding.UTF8.GetBytes(String.Join("\n",result.rows))));
                    Console.Out.Flush();
                }
            }
        }
    }
}
