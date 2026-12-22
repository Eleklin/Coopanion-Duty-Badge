"""Windows integration tests. Only the fixture-bound QA binary performs writes."""
from pathlib import Path
import subprocess as sp, hashlib, ctypes, os, shutil, stat, sys
suffix='-r2' if '--r2' in sys.argv else ''
g=Path(__file__).resolve().parent
root=g/'fixture'
work=root/'.duty-0230'
rows=[line.split('\t') for line in (g/f'generated{suffix}/manifest.tsv').read_text().splitlines()]
def source(path):
    return (g if path.startswith('Uninstall') else g/'base')/path
if not root.exists():
    for _,_,path in rows:
        (root/path).parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(source(path),root/path)
def digest(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def snapshot():
    return {p.relative_to(root).as_posix():digest(p) for p in root.rglob('*') if p.is_file()}
base={p:h for h,_,p in rows}
for name in ('data/account.mock','data/config.mock','extensions/test.mock'):
    p=root/name
    p.parent.mkdir(exist_ok=True)
    if not p.exists():p.write_bytes(os.urandom(32))
    base[name]=digest(p)
assert snapshot()==base
def run(action,code=0,reason='',answer=None,path=root,**env):
    r=sp.run([g/f'DutyTest{suffix}.exe',action,path],input=(answer if answer!=None else action.upper())+'\n',
             capture_output=True,encoding='utf8',env={**os.environ,**env})
    text=r.stdout+r.stderr
    assert r.returncode==code and reason in text,(action,r.returncode,text)
    print('PASS',action,code,reason,env,text.strip().splitlines()[-1][:90],flush=True)
def clean():
    assert not work.exists() and snapshot()==base
    print('PASS full inventory and original SHA-256',len(base),flush=True)
ui,cache=[root/r[2] for r in rows[:2]]
exe=root/'Coopanion.exe'
pkg=root/'resources/app/package.json'
def reset(p):shutil.copyfile(source(p.relative_to(root).as_posix()),p)
k=ctypes.WinDLL('kernel32',use_last_error=True)
k.CreateFileW.restype=ctypes.c_void_p
def lock(p):
    h=k.CreateFileW(str(p),0x80000000,0,None,3,0,None)
    assert h!=ctypes.c_void_p(-1).value
    return ctypes.c_void_p(h)
handles=[lock(root/name) for name in base if name.endswith('.mock')]
try:
    run('check',0,'干净原版')
    run('install',3,'已取消',answer='NO')
    run('install',1,'fixture',path=g/'wrong')
    run('install')
    assert set(p.name for p in work.iterdir())=={'original0','original1','original.sha256','state','journal'}
    assert [digest(work/f'original{i}') for i in range(2)]==[r[0] for r in rows[:2]]
    assert (work/'journal').read_text().count('VERIFIED')==2
    run('check',0,'补丁已安装')
    run('install',1,'重复安装')
finally:
    for h in handles:k.CloseHandle(h)
expected=base|{p:after for _,after,p in rows[:2]}
assert {p:h for p,h in snapshot().items() if not p.startswith('.duty-0230/')}==expected
print('PASS only two changes; exclusive mock data locks during check/install')
run('uninstall')
clean()
pkg.write_bytes(pkg.read_bytes().replace(b'0.2.30',b'0.2.31'))
run('install',1,'版本')
reset(pkg)
with exe.open('r+b') as f:
    f.seek(60);f.seek(int.from_bytes(f.read(4),'little')+4);f.write(b'\x64\xaa')
run('install',1,'架构错误')
reset(exe)
un=root/'Uninstall Coopanion.exe'
un.unlink()
run('install',1,'缺少官方卸载器')
reset(un)
extra=root/'resources/app/core/duty.ts'
extra.write_bytes(b'old')
run('install',1,'额外残留')
extra.unlink()
flag=root/'.coopanion-update'
flag.mkdir()
run('install',1,'官方更新')
flag.rmdir()
for target in [exe,cache]:
    h=lock(target)
    try:run('install',1,'占用')
    finally:k.CloseHandle(h)
ui.chmod(stat.S_IREAD)
try:run('install',1,'权限')
finally:ui.chmod(stat.S_IWRITE)
assert not work.exists()
run('install',1,'正在回滚',DUTY_FAIL='swap0')
clean()
for point in ['prepared','swap0','swap1']:
    run('install',78,DUTY_CRASH=point)
    run('check',2,'repair')
    run('install',1,'混装')
    run('repair')
    clean()
run('install')
run('uninstall',78,DUTY_CRASH='restore1')
run('repair')
clean()
run('install')
(work/'original0').write_bytes(b'broken')
run('uninstall',1,'备份损坏')
shutil.copyfile(source(rows[0][2]),work/'original0')
reset(ui)
run('check',2,'repair')
pkg.write_bytes(b'updated')
run('repair',1,'官方程序修复')
run('install',1,'官方程序修复')
assert pkg.read_bytes()==b'updated' and digest(cache)==rows[1][1]
reset(pkg)
reset(cache)
run('install',1,'混装')
run('repair')
clean()
print('PASS G4 simulated installation suite')
