# 이번 달 유튜브를 조회수 순으로 찾는다. 실행: python3 -I scripts/youtube.py "해킹 보안 사고" "개발자 AI"
import sys,re,json,urllib.request,urllib.parse
def get(u):
    r=urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0','Accept-Language':'ko-KR,ko;q=0.9'}); return urllib.request.urlopen(r,timeout=20).read().decode('utf8','replace')
def walk(o):
    if isinstance(o,dict):
        if 'videoRenderer' in o: yield o['videoRenderer']
        for v in o.values(): yield from walk(v)
    elif isinstance(o,list):
        for v in o: yield from walk(v)
for q in sys.argv[1:]:
    try:
        # sp: 이번 달 업로드, 조회수 순
        t=get('https://www.youtube.com/results?search_query='+urllib.parse.quote(q)+'&sp=CAMSBAgEEAE%253D')
        m=re.search(r'ytInitialData = (\{.*?\});</script>',t,re.S); print('##',q,len(t),bool(m))
        for v in list(walk(json.loads(m.group(1))))[:8]:
            g=lambda k:(v.get(k) or {}).get('simpleText') or ''.join(x['text'] for x in (v.get(k) or {}).get('runs',[]))
            print(v['videoId'],g('title'),'|',g('ownerText'),'|',g('viewCountText'),'|',g('publishedTimeText'),'|',g('lengthText'))
    except Exception as e: print('##',q,'ERR',e)
