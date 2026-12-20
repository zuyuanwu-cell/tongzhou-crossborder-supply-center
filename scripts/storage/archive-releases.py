#!/usr/bin/env python3
"""Cold storage of release tar streams using ordinary concatenable gzip members.

Metadata and file bytes stay in the TAR stream. No archive member is extracted.
A verified manifest replaces the old TGZ only when --archive is requested.
"""
import argparse, datetime, fcntl, gzip, hashlib, io, json, os, re, shutil, stat, sys, tarfile, time, uuid
from pathlib import Path

ROOT=Path('/data/tongzhou-backup/tongzhou-supply')
STORE=ROOT/'release-cold-v1'
MiB=1024**2
GATE=6500000*1024
def ensure(value,message):
    if not value: raise ValueError(message)
def syncdir(p):
    fd=os.open(str(p),os.O_RDONLY|os.O_DIRECTORY)
    try: os.fsync(fd)
    finally: os.close(fd)
def save(p,content):
    tmp=p.with_name('.tmp-'+uuid.uuid4().hex)
    with tmp.open('xb') as h:
        h.write(content)
        h.flush()
        os.fsync(h.fileno())
    try:
        os.link(str(tmp),str(p))
    finally:
        tmp.unlink()
    syncdir(p.parent)
def sha(data):return hashlib.sha256(data).hexdigest()
def file_sha(p):
    h=hashlib.sha256()
    with p.open('rb') as f:
        for block in iter(lambda:f.read(MiB),b''):h.update(block)
    return h.hexdigest()
def segments(f):
    # Retain every original header, padding byte and end marker. Split large
    # files at file-relative boundaries to share unchanged database pages.
    buf=bytearray()
    while True:
        hdr=f.read(512)
        ensure(len(hdr)==512,'short tar header')
        buf.extend(hdr)
        if hdr==bytes(512):
            end=f.read(512)
            ensure(end==bytes(512),'short tar footer')
            buf.extend(end)
            while True:
                tail=f.read(MiB)
                if not tail:break
                ensure(not tail.strip(b'\0'),'unexpected non-zero tar trailer')
                buf.extend(tail)
                if len(buf)>=MiB:yield bytes(buf);buf.clear()
            if buf:yield bytes(buf)
            break
        member=tarfile.TarInfo.frombuf(hdr,'utf-8','surrogateescape')
        ensure(member.type!=tarfile.GNUTYPE_SPARSE and member.size>=0,'unsupported sparse/invalid member')
        n=((member.size+511)//512)*512
        if n>=128*1024 or len(buf)>=MiB:
            yield bytes(buf);buf.clear()
        while n:
            part=f.read(min(n,MiB))
            ensure(len(part)==min(n,MiB),'short tar member')
            if n>=128*1024:yield part
            else:buf.extend(part)
            n-=len(part)
def verify(manifest, output=None):
    h=hashlib.sha256()
    count=0
    for name in manifest['parts']:
        ensure(re.fullmatch('[0-9a-f]{64}',name),'invalid object')
        p=STORE/'blocks'/(name+'.gz')
        ensure(not p.is_symlink(),'symlink in object store')
        block=p.read_bytes()
        data=gzip.decompress(block)
        ensure(sha(data)==name,'stored object does not match')
        count+=len(data);h.update(data)
        if output is not None:output.write(block)
    ensure(count==manifest['tar_bytes'] and h.hexdigest()==manifest['tar_sha256'],'archive mismatch')
def signature(f):
    st=f.lstat()
    ensure(stat.S_ISREG(st.st_mode) and st.st_uid==0 and st.st_nlink==1,'expected root-owned single regular file')
    return (st.st_dev,st.st_ino,st.st_size,st.st_mtime_ns,st.st_ctime_ns)
def archive(f,commit):
    before=signature(f)
    ensure(f.resolve()==f and f.parent.stat().st_uid==0 and not f.parent.stat().st_mode&0o022,'unsafe source')
    ensure(shutil.disk_usage(str(STORE)).free > GATE+1024*MiB+f.stat().st_size,'preserving backup headroom')
    source=str(f.relative_to(ROOT))
    key=sha(source.encode())
    ref=STORE/'catalog'/(key+'.json')
    orig=file_sha(f)
    added=0
    if not ref.exists():
        m=dict(source=source,tgz_sha256=orig,tgz_bytes=before[2],mtime_ns=before[3],parts=[])
        h=hashlib.sha256();raw=0
        with gzip.open(str(f),'rb') as stream:
            for part in segments(stream):
                raw+=len(part);h.update(part)
                name=sha(part)
                dest=STORE/'blocks'/(name+'.gz')
                if not dest.exists():
                    if added>before[2]+256*MiB:raise ValueError('unexpected expansion')
                    packed=gzip.compress(part,compresslevel=5)
                    save(dest,packed)
                    added+=dest.stat().st_blocks*512
                m['parts'].append(name)
        m.update(tar_sha256=h.hexdigest(),tar_bytes=raw,added_bytes=added)
        save(ref,(json.dumps(m,sort_keys=True)+'\n').encode())
    m=json.loads(ref.read_text())
    ensure(m['tgz_sha256']==orig and m['source']==source,'source no longer matches')
    verify(m)
    ensure(before==signature(f),'source changed')
    if commit:
        pointer=f.with_name(f.name+'.archive.json')
        if not pointer.exists():save(pointer,ref.read_bytes())
        ensure(pointer.read_bytes()==ref.read_bytes(),'pointer mismatch')
        ensure(before==signature(f) and file_sha(f)==orig,'source changed during verification')
        f.unlink()
        syncdir(f.parent)
    print(json.dumps(dict(source=source,mode='archived' if commit else 'verified',original=before[2],
        added=m['added_bytes'],tar_sha256=m['tar_sha256'],parts=len(m['parts']))),flush=True)
def run():
    ap=argparse.ArgumentParser()
    group=ap.add_mutually_exclusive_group(required=True)
    group.add_argument('--prepare',action='store_true')
    group.add_argument('--archive',action='store_true')
    group.add_argument('--restore',type=Path,metavar='MANIFEST')
    group.add_argument('--verify',type=Path,metavar='MANIFEST')
    ap.add_argument('--output',type=Path)
    ap.add_argument('--limit',type=int,default=4)
    ap.add_argument('--older-than',type=int,default=30)
    args=ap.parse_args()
    os.umask(0o077)
    ensure(os.path.ismount('/data') and ROOT.resolve()==ROOT,'check backup mount')
    for p in (STORE,STORE/'catalog',STORE/'blocks'):
        p.mkdir(mode=0o700,exist_ok=True)
        ensure(p.resolve()==p and p.stat().st_uid==0 and not p.stat().st_mode&0o077,'unsafe store')
    if args.restore or args.verify:
        m=json.loads((args.restore or args.verify).read_text())
        if args.restore:
            ensure(args.output is not None,'supply a new output path')
            with args.output.open('xb') as out: verify(m,out)
        else:verify(m)
        print('verified',m['source'],m['tar_sha256'])
        return
    lock=(STORE/'.lock').open('a')
    fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    ensure(args.older_than>=30 and 0<args.limit<=300,'unsafe retention settings')
    cutoff=time.time()-args.older_than*86400
    paths=[]
    for pattern in ['*/project-before.tgz','*/releases/*/project-before.tgz']:
        for f in ROOT.glob(pattern):
            if (not re.fullmatch(r'20[0-9]{6}_[0-9]{6}(?:-[-a-zA-Z0-9_.]+)?',f.parent.name)
                or f.is_symlink() or f.resolve()!=f or f.stat().st_mtime>=cutoff):continue
            if datetime.datetime.strptime(f.parent.name[:15],'%Y%m%d_%H%M%S').timestamp()>=cutoff: continue
            paths.append(f)
    for f in sorted(paths,reverse=True,key=lambda f:f.parent.name)[:args.limit]:
        archive(f,args.archive)
if __name__=='__main__':run()
