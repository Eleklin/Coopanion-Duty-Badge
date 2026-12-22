"""Compare npm tarballs and exercise a separate host source patch, never the live install."""
from pathlib import Path
import difflib, hashlib, json, tarfile, subprocess

market = Path(__file__).resolve().parent
root = market.parent
def files(version):
    path = market / f'cortico-world-duty-badge-{version}.tgz'
    with tarfile.open(path) as archive:
        assert len(archive.getmembers()) == 11
        return {m.name: archive.extractfile(m).read() for m in archive if m.isfile()}

old, new = files('0.1.1'), files('0.1.2')
assert len(new) == 11 and old.keys() == new.keys()
assert {p for p in new if old[p] != new[p]} == {'package/package.json','package/README.md','package/CHANGELOG.md'}
a,b = [json.loads(x['package/package.json']) for x in (old,new)]
assert b['version']=='0.1.2'
assert {**a,'version':b['version'],'cortico':{**a['cortico'],'displayName':'当班名牌'}} == b
for p,body in new.items():
    assert (market/p).read_bytes()==body
    target=market/'compat-r2/node_modules/cortico-world-duty-badge'/Path(p).relative_to('package')
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_bytes(body)
print('Only version, displayName, README and changelog changed.',hashlib.sha256((market/'cortico-world-duty-badge-0.1.2.tgz').read_bytes()).hexdigest())
src=(root/'host/core/duty.ts').read_text(encoding='utf8')
updated=src.replace("record.version === '0.1.0'", "(record.version === '0.1.0' || record.version === '0.1.1' || record.version === '0.1.2')")
assert src!=updated
diff=''.join(difflib.unified_diff(src.splitlines(True),updated.splitlines(True),'a/core/duty.ts','b/core/duty.ts'))
(market/'host-r2.patch').write_text(diff,encoding='utf8',newline='\n')
subprocess.run(['git','apply','--check','../market/host-r2.patch'],cwd=root/'host',check=True)
(market/'compat-r2/duty.ts').write_text(updated,encoding='utf8',newline='\n')
(market/'compat-r2/duty-store.ts').write_bytes((root/'host/core/duty-store.ts').read_bytes())
