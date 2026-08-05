from pathlib import Path
import re, subprocess, json, sys, tempfile
root=Path('/mnt/data/Madarij-release-engineering/checkpoints')
results=[]
for path in sorted(root.glob('T*.html')):
    html=path.read_text('utf-8')
    scripts=[]
    for m in re.finditer(r'<script([^>]*)>(.*?)</script>',html,re.S|re.I):
        attrs=m.group(1)
        if re.search(r'type\s*=\s*["\']application/json["\']',attrs,re.I): continue
        scripts.append(m.group(2))
    js='\n;\n'.join(scripts)
    tmp=path.with_suffix('.syntax.js')
    tmp.write_text(js,'utf-8')
    p=subprocess.run(['node','--check',str(tmp)],capture_output=True,text=True)
    results.append({'file':path.name,'pass':p.returncode==0,'stderr':p.stderr[-2000:]})
    tmp.unlink()
print(json.dumps(results,indent=2,ensure_ascii=False))
if not all(r['pass'] for r in results): sys.exit(1)
