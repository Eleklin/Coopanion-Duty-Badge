// Windows x64, .NET Framework 4.8. No shell, registry, download, elevation or app launch.
using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Threading;
using Microsoft.Win32.SafeHandles;

static class DutyPatch {
    sealed class Entry {
        internal string Path, Before, After, Actual;
        internal Entry(string line) {
            var f = line.Split('\t');
            Path = f[2].Replace('/','\\'); Before = f[0]; After = f[1];
        }
    }
    static readonly Encoding Utf = new UTF8Encoding(false,true);
    static readonly List<Entry> Files = new List<Entry>();
    static readonly HashSet<string> Checked = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    static readonly SecurityIdentifier User = WindowsIdentity.GetCurrent().User;
    static string root, work, phase, originals;
    static int patched;
    static string Active { get { return "ACTIVE " + Files[1].After; } }
    static string W(string name) { return Path.Combine(work,name); }
    static string Target(int i) { return Path.Combine(root,Files[i].Path); }
    static string Backup(int i) { return W("original"+i); }
    static string Stage(int i) { return W("stage"+i); }
    static Stream Resource(string name) { return Assembly.GetExecutingAssembly().GetManifestResourceStream(name); }
    static void Require(bool ok,string why) { if(!ok) throw new IOException(why); }
    static string Hash(Stream stream) {
        using(var sha = SHA256.Create()) return BitConverter.ToString(sha.ComputeHash(stream)).Replace("-","").ToLowerInvariant();
    }
    [StructLayout(LayoutKind.Sequential)]
    struct Info {
        internal uint attr,createdLo,createdHi,accessLo,accessHi,writeLo,writeHi,serial,sizeHi,sizeLo,links,idHi,idLo;
    }
    [DllImport("kernel32.dll",SetLastError=true)]
    static extern bool GetFileInformationByHandle(SafeFileHandle h,out Info info);
    static void Single(FileStream stream) {
        Info i;
        Require(GetFileInformationByHandle(stream.SafeFileHandle,out i) && i.links==1 &&
                (i.attr & (uint)FileAttributes.ReparsePoint)==0,"不支持硬链接或重解析点："+stream.Name);
    }
    static bool Exists(string file) {
        try {
            var a=File.GetAttributes(file);
            Require((a & FileAttributes.ReparsePoint)==0,"拒绝重解析点："+file);
            return true;
        } catch(FileNotFoundException){return false;} catch(DirectoryNotFoundException){return false;}
    }
    static void DirectoryChain(string path) {
        if(Checked.Contains(path)) return;
        var parent=Directory.GetParent(path);
        if(parent!=null) DirectoryChain(parent.FullName);
        Require(Exists(path) && Directory.Exists(path),"目录不存在："+path);
        Checked.Add(path);
    }
    static string Digest(string file) {
        DirectoryChain(Path.GetDirectoryName(file));
        Require(Exists(file),"缺少程序文件："+file);
        using(var s=File.Open(file,FileMode.Open,FileAccess.Read,FileShare.Read)) {Single(s);return Hash(s);}
    }
    static void Setup(string path) {
        Require(Environment.Is64BitOperatingSystem && Environment.Is64BitProcess,"仅支持 Windows x64");
        Require(path.Length>3 && path[1]==':' && path[2]=='\\' && path.IndexOf(':',2)<0 &&
                !path.Contains("/") && !path.Contains("..") && !path.Contains(".\\") &&
                path.Split('\\').All(x=>!x.EndsWith(" ")&&!x.EndsWith(".")),"请使用本机绝对安装路径，拒绝网络路径或路径别名");
        root=Path.GetFullPath(path).TrimEnd('\\');
#if QA
        Require(root==Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"fixture"),"测试程序只接受隔离 fixture");
#else
        Require(!root.Split('\\').Any(x=>String.Equals(x,"data",StringComparison.OrdinalIgnoreCase) ||
                String.Equals(x,"extensions",StringComparison.OrdinalIgnoreCase)),"拒绝数据或扩展路径");
#endif
        Require(root.Length>3 && root.Length<=125 && !root.Contains("~"),"安装路径过长、短名称或为驱动器根目录");
        var drive=new DriveInfo(Path.GetPathRoot(root));
        Require(drive.DriveType==DriveType.Fixed && drive.DriveFormat=="NTFS","仅支持本地 NTFS 固定卷");
        work=Path.Combine(root,".duty-0230");
        DirectoryChain(root);
        using(var r=new StreamReader(Resource("manifest"),Utf)) {
            string line;
            while((line=r.ReadLine())!=null) Files.Add(new Entry(line));
        }
        Require(Files.Count==5125 && Files.Count(f=>f.After!="-")==2,"安装器内置清单异常");
        originals=String.Join("\n",Files.Take(2).Select(f=>f.Before+" "+f.Path))+"\n";
    }
    static void NoUpdate() {
        foreach(string name in new[]{".coopanion-update",".coopanion-update-cleanup"})
            Require(!Exists(Path.Combine(root,name)),"官方更新尚未完成，拒绝写入："+name);
    }
    static void VerifyDirectory() {
        DirectoryChain(work);
        var acl=Directory.GetAccessControl(work);
        Require(acl.AreAccessRulesProtected && acl.GetOwner(typeof(SecurityIdentifier)).Equals(User),
                "事务目录所有者或继承权限异常");
        foreach(FileSystemAccessRule rule in acl.GetAccessRules(true,true,typeof(SecurityIdentifier)))
            Require(rule.IdentityReference.Equals(User),"事务目录存在其他主体权限");
        var allowed=new[]{"original0","original1","stage0","stage1","state","state.tmp","original.sha256","journal"};
        foreach(var p in Directory.GetFileSystemEntries(work)) {
            Require(allowed.Contains(Path.GetFileName(p)) && Exists(p) && File.Exists(p),"事务目录含未知项目，停止："+p);
            using(var s=File.OpenRead(p)) Single(s);
        }
    }
    static void VerifyBackup() {
        Require(File.ReadAllText(W("original.sha256"),Utf)==originals,"原始摘要记录损坏，停止恢复");
        for(int i=0;i<2;i++) Require(Digest(Backup(i))==Files[i].Before,"备份损坏，停止恢复："+Files[i].Path);
    }
    static void Inspect() {
        Checked.Clear();DirectoryChain(root);NoUpdate();
        Console.WriteLine("Coopanion 0.2.30 / Windows x64 / GitHub NSIS\n目录："+root);
        Console.WriteLine("替换 2 项；新增程序文件 0。受限事务目录："+work);
        foreach(var row in Files.Take(2))
            Console.WriteLine(row.Path+"\n  原始 "+row.Before+"\n  目标 "+row.After);
        var exe=Path.Combine(root,"Coopanion.exe");
        Require(Exists(exe),"路径错误：请选择含 Coopanion.exe 的安装目录");
        using(var s=File.OpenRead(exe)) using(var r=new BinaryReader(s)) {
            Single(s);Require(r.ReadUInt16()==0x5a4d,"无效的 Windows 程序");
            s.Position=60; s.Position=r.ReadUInt32();
            Require(r.ReadUInt32()==0x4550 && r.ReadUInt16()==0x8664,"架构错误：只支持 x64");
        }
        Require(Exists(Path.Combine(root,"Uninstall Coopanion.exe")),"缺少官方卸载器，拒绝便携版或错误渠道");
        patched=0;
        foreach(var row in Files) {
            row.Actual=Digest(Path.Combine(root,row.Path));
            if(row.After!="-")Console.WriteLine("当前 "+row.Actual+" "+row.Path);
            if(row.Actual==row.After)patched++;
            else Require(row.Actual==row.Before,"版本、渠道或文件指纹不符，可能已更新或混装；请先用官方程序修复："+row.Path);
        }
        // Never enumerate the installation root or descend into unknown directories.
        var known=new HashSet<string>(Files.Select(row=>Path.Combine(root,row.Path)),StringComparer.OrdinalIgnoreCase);
        var dirs=Checked.Where(d=>d.StartsWith(root+"\\",StringComparison.OrdinalIgnoreCase)).ToArray();
        known.UnionWith(dirs);
        foreach(string dir in dirs)
            foreach(string f in Directory.GetFileSystemEntries(dir)) {
                string name=Path.GetFileName(f).ToLowerInvariant();
                if(name=="data" || name=="extensions") continue;
                Require(known.Contains(f),"程序目录含额外残留，请先修复："+f);
            }
        phase=null;
        if(Exists(work)) {
            VerifyDirectory();
            phase=Exists(W("state"))?File.ReadAllText(W("state"),Utf):"PREPARE";
            Require(new[]{"PREPARE","APPLY","RESTORE","DONE",Active}.Contains(phase),"未知事务版本或状态损坏，拒绝覆盖");
            if(phase=="PREPARE" || phase=="DONE") Require(patched==0,"事务与程序不一致，需官方修复");
            else VerifyBackup();
        }
        Console.WriteLine("已核对 "+Files.Count+" 项；状态："+(phase==null ?
            (patched==0?"干净原版":"无备份的补丁或混装，需官方修复"):
            phase==Active && patched==2?"补丁已安装": "事务中断或更新残留，请执行 repair 恢复原版 ["+phase+"]"));
        Require(phase!=null || patched==0,"无可信事务备份，拒绝覆盖");
    }
    static void Write(string file,byte[] bytes,bool append=false) {
        using(var s=new FileStream(file,append?FileMode.Append:FileMode.CreateNew,FileAccess.Write,FileShare.None)) {
            Single(s);s.Write(bytes,0,bytes.Length);s.Flush(true);
        }
    }
    static void Log(string msg) {
        Write(W("journal"),Utf.GetBytes(DateTime.UtcNow.ToString("o")+" "+msg+"\n"),true);
    }
    static void State(string value) {
        string temp=W("state.tmp"),final=W("state");
        if(Exists(temp))File.Delete(temp);
        Write(temp,Utf.GetBytes(value));
        if(Exists(final))File.Replace(temp,final,null);else File.Move(temp,final);
        phase=value;Log(value);
    }
    static void Fault(string step) {
#if QA
        if(Environment.GetEnvironmentVariable("DUTY_CRASH")==step)Environment.Exit(78);
        if(Environment.GetEnvironmentVariable("DUTY_FAIL")==step)throw new IOException("测试故障 "+step);
#endif
    }
    static void Preflight() {
        Require(new DriveInfo(Path.GetPathRoot(root)).AvailableFreeSpace>40000000,"同卷可用空间不足 40 MB");
        for(int i=0;i<2;i++)
            using(var s=File.Open(Target(i),FileMode.Open,FileAccess.ReadWrite,FileShare.None))
                {Single(s);Require(Hash(s)==Files[i].Actual,"确认后文件已变化");}
    }
    static void StageFile(int i,bool restoring) {
        string temp=Stage(i);
        if(Exists(temp))File.Delete(temp);
        if(restoring)Write(temp,File.ReadAllBytes(Backup(i)));
        else using(var gz=new GZipStream(Resource(i+".gz"),CompressionMode.Decompress))
        using(var output=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None)) {
            gz.CopyTo(output);output.Flush(true);
        }
        Require(Digest(temp)==(restoring?Files[i].Before:Files[i].After),"暂存摘要错误");
    }
    static void Swap(int i,bool restoring) {
        NoUpdate();Checked.Clear();VerifyDirectory();
        var row=Files[i];
        string from=restoring?row.After:row.Before,to=restoring?row.Before:row.After;
        Require(Digest(Target(i))==from && Digest(Stage(i))==to,"替换前文件已变化，停止");
        Log("BEGIN "+row.Path+" "+from+" -> "+to);
        File.Replace(Stage(i),Target(i),null);
        Fault((restoring?"restore":"swap")+i);
        Require(Digest(Target(i))==to,"替换后摘要错误");
        Log("VERIFIED "+row.Path+" "+to);
    }
    static void Cleanup() {
        VerifyDirectory();
        for(int i=0;i<2;i++)Require(Digest(Target(i))==Files[i].Before,"原版复核失败");
        State("DONE");
        foreach(var f in new[]{"stage0","stage1","original0","original1","original.sha256","state.tmp","journal","state"})
            File.Delete(W(f));
        Directory.Delete(work,false);
        Console.WriteLine("原版摘要复核通过，已移除本次事务目录。");
    }
    static void Restore() {
        if(phase=="PREPARE" || phase=="DONE"){ Cleanup();return; }
        VerifyBackup();State("RESTORE");
        for(int i=1;i>=0;i--) {
            var hash=Digest(Target(i));
            if(hash==Files[i].Before)continue;
            Require(hash==Files[i].After,"未知文件，停止恢复");
            StageFile(i,true);Swap(i,true);
        }
        Cleanup();
    }
    static void Install() {
        var acl=new DirectorySecurity();
        acl.SetAccessRuleProtection(true,false);acl.SetOwner(User);
        acl.AddAccessRule(new FileSystemAccessRule(User,FileSystemRights.FullControl,
            InheritanceFlags.ContainerInherit|InheritanceFlags.ObjectInherit,PropagationFlags.None,AccessControlType.Allow));
        Require(!Exists(work),"出现新事务，请重新检查");
        Directory.CreateDirectory(work,acl);VerifyDirectory();
        State("PREPARE");
        Write(W("original.sha256"),Utf.GetBytes(originals));
        for(int i=0;i<2;i++) {
            Write(Backup(i),File.ReadAllBytes(Target(i)));
            StageFile(i,false);
        }
        VerifyBackup();Fault("prepared");State("APPLY");
        for(int i=0;i<2;i++)Swap(i,false);
        NoUpdate();
        for(int i=0;i<2;i++)Require(Digest(Target(i))==Files[i].After,"提交前校验失败");
        State(Active);
        Console.WriteLine("安装完成。更新后不会自动重新安装。");
    }
    static void ValidateAction(string action) {
        if(action=="install")Require(phase==null && patched==0,"拒绝重复安装或混装。请先检查或修复。");
        if(action=="uninstall")Require(phase==Active && patched==2,"仅可卸载完整补丁；中断或残留请用 repair");
        if(action=="repair")Require(phase!=null && !(phase==Active && patched==2),"没有可恢复的中断事务；完整补丁请用 uninstall");
    }
    static int Main(string[] args) {
        Console.OutputEncoding=Utf;
        try {
            Require(args.Length==2 && new[]{"check","install","repair","uninstall"}.Contains(args[0]),
                "用法: DutyPatch.exe check|install|repair|uninstall \"安装目录绝对路径\"");
            Setup(args[1]);
            string action=args[0];
            using(var mutex=new Mutex(false,@"Local\CoopanionDuty0230")) {
                bool held;
                try{held=mutex.WaitOne(0);}catch(AbandonedMutexException){held=true;}
                Require(held,"另一个补丁事务正在进行");
                Inspect();
                if(action=="check")return phase!=null && !(phase==Active && patched==2)?2:0;
                ValidateAction(action);
                Console.WriteLine("请退出 Coopanion。"+(action=="install"?"安装补丁":"从已验证备份恢复原版，清理事务")+
                    "。输入 "+action.ToUpperInvariant()+" 确认，其他输入取消：");
                if(Console.ReadLine()!=action.ToUpperInvariant()){Console.WriteLine("已取消，未写入");return 3;}
                var prior=phase;
                int count=patched;
                Inspect();ValidateAction(action);Require(prior==phase && count==patched,"状态已变化");
                // Deny opening the selected image while changing files; never launch or terminate it.
                using(var image=File.Open(Path.Combine(root,"Coopanion.exe"),FileMode.Open,FileAccess.ReadWrite,FileShare.None)){
                    Single(image);Require(Hash(image)==Files.First(x=>x.Path=="Coopanion.exe").Before,"程序已变化");
                    Preflight();
                    if(action=="install"){
                        try{Install();}
                        catch(Exception e){
                            Console.Error.WriteLine("安装失败："+e.Message);
                            if(phase!=null && phase!=Active){Console.Error.WriteLine("正在回滚");Restore();}
                            throw;
                        }
                    } else Restore();
                }
            }
            return 0;
        } catch(Exception e){
            Console.Error.WriteLine("已停止："+e.Message+" 若程序运行、文件占用或权限不足，请退出或检查权限。存在中断事务时先 check，再 repair。");
            return 1;
        }
    }
}
