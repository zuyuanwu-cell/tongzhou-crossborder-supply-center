#!/usr/bin/env python3
"""Deduplicate immutable release assets only. Run as root with no deployments active."""
import argparse, datetime, fcntl, hashlib, json, os, stat, time, uuid
from collections import defaultdict
from pathlib import Path

VAULT = Path('/data/tongzhou-backup/tongzhou-supply')
STAGES = Path('/data/tongzhou-release-staging-archive-20261215')
SUFFIX = {'.jpg','.jpeg','.webp','.png','.woff2','.woff','.ttf','.mp4','.js','.css','.svg'}
SKIP = {'node_modules','.git','.cache','pg-nightly','uploads','live','logs','data','preview-cache'}
def digest(p):
    h = hashlib.sha256()
    with open(str(p), 'rb') as f:
        for block in iter(lambda:f.read(1024*1024), b''):
            h.update(block)
    return h.hexdigest()

def identical(a,b):
    with open(str(a),'rb') as x, open(str(b),'rb') as y:
        while True:
            left=x.read(1024*1024)
            if left != y.read(1024*1024): return False
            if not left: return True

def signature(p):
    s=p.lstat()
    return (s.st_dev,s.st_ino,s.st_uid,s.st_gid,s.st_mode,s.st_size,s.st_mtime_ns)

def candidates(root,cutoff):
    if not root.is_dir() or root.resolve()!=root: return
    dev=root.stat().st_dev
    for base,dirs,files in os.walk(str(root),followlinks=False):
        p=Path(base)
        parts=p.relative_to(root).parts
        st=p.lstat()
        if st.st_dev!=dev or st.st_uid!=0 or st.st_mode&0o022:
            dirs[:]=[]
            continue
        if len(parts)==1 and (st.st_mtime>cutoff or parts[0].startswith('maintenance-')):
            dirs[:]=[]
            continue
        dirs[:]=[d for d in dirs if d not in SKIP and not (p/d).is_symlink()]
        if not parts or (root!=STAGES and not any(n in ('dist-before','dist','public') or n.startswith('dist.backup-') for n in parts[1:])):continue
        for name in files:
            f=p/name
            if f.suffix.lower() not in SUFFIX or name.startswith('.'):continue
            s=f.lstat()
            if (not stat.S_ISREG(s.st_mode) or s.st_uid!=0 or s.st_mode&0o022 or s.st_size<65536
                or s.st_dev!=dev or s.st_mtime>cutoff or s.st_nlink!=1 or os.listxattr(str(f))):continue
            yield f,s

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--apply',action='store_true')
    ap.add_argument('--age-days',type=int,default=7)
    args=ap.parse_args()
    if args.age_days<3:raise ValueError('Minimum age is three days')
    os.umask(0o077)
    if not os.path.ismount('/data') or VAULT.resolve()!=VAULT:raise RuntimeError('Backup mount missing')
    lock=open('/www/backup/tongzhou-supply/.deploy-overseas-monthly.lock','a')
    fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    cutoff=time.time()-args.age_days*86400
    groups=defaultdict(list)
    for root in [VAULT, STAGES]:
        for f,s in candidates(root,cutoff):
            groups[(s.st_dev,s.st_mode,s.st_uid,s.st_gid,s.st_size)].append(f)
    audit=Path(__file__).resolve().parent/('assets-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.jsonl')
    count=size=0
    with open(str(audit),'x') as out:
        for items in groups.values():
            if len(items)<2: continue
            sources={}
            for f in sorted(items):
                first=signature(f)
                key=digest(f)
                if key not in sources:
                    sources[key]=(f,first)
                    continue
                origin,initial=sources[key]
                if signature(origin)!=initial or signature(f)!=first or not identical(origin,f):
                    raise RuntimeError('Asset changed while comparing')
                before=f.lstat()
                if before.st_nlink!=1:continue
                print(json.dumps(dict(source=str(origin),snapshot=str(f),sha256=key,mtime_ns=before.st_mtime_ns,
                    bytes=before.st_size,apply=args.apply)),file=out,flush=True)
                if args.apply:
                    tmp=f.with_name('.link-'+uuid.uuid4().hex)
                    os.link(str(origin),str(tmp),follow_symlinks=False)
                    try:
                        if signature(tmp)!=initial or signature(f)!=first:raise RuntimeError('Asset changed before link')
                        os.replace(str(tmp),str(f))
                    finally:
                        if tmp.exists():tmp.unlink()
                    if not f.samefile(origin) or digest(f)!=key:raise RuntimeError('Recheck failed')
                count+=1
                size+=before.st_blocks*512
        os.fsync(out.fileno())
    print(json.dumps(dict(files=count,MiB=round(size/2**20,1),applied=args.apply,audit=str(audit))))

if __name__=='__main__':main()
