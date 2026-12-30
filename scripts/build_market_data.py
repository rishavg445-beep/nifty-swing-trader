import json,datetime,time
from pathlib import Path
import yfinance as yf
SYMBOLS="RELIANCE TCS HDFCBANK ICICIBANK BHARTIARTL SBIN INFY LIC HINDUNILVR ITC LT AXISBANK KOTAKBANK BAJFINANCE MARUTI SUNPHARMA TATAMOTORS TATASTEEL M&M ULTRACEMCO HCLTECH WIPRO ONGC NTPC POWERGRID COALINDIA ADANIENT ADANIPORTS JSWSTEEL INDUSINDBK BAJAJFINSV ASIANPAINT TITAN NESTLEIND TECHM GRASIM DRREDDY CIPLA EICHERMOT HEROMOTOCO DIVISLAB APOLLOHOSP BRITANNIA TRENT BEL HAL PFC RECLTD DLF VEDL".split()
INDEXES={"NIFTY":"^NSEI","BANK NIFTY":"^NSEBANK","SENSEX":"^BSESN"}
def get(ticker):
 d=yf.download(ticker,period='1y',interval='1d',auto_adjust=True,progress=False,threads=False)
 if d is None or d.empty:return []
 if getattr(d.columns,'nlevels',1)>1:d.columns=d.columns.get_level_values(0)
 out=[]
 for ix,row in d.iterrows():
  try:
   o,h,l,c=[float(row[k]) for k in ('Open','High','Low','Close')]
   if not all(v==v for v in (o,h,l,c)):continue
   out.append({'d':ix.strftime('%Y-%m-%d'),'o':round(o,2),'h':round(h,2),'l':round(l,2),'c':round(c,2),'v':int(row.get('Volume',0) or 0)})
  except Exception:pass
 return out[-260:]
def ema(a,p):
 if len(a)<p:return None
 v=sum(a[:p])/p;k=2/(p+1)
 for x in a[p:]:v=x*k+v*(1-k)
 return round(v,2)
def main():
 stocks={}
 for i,s in enumerate(SYMBOLS):
  try:
   a=get(s+'.NS')
   if len(a)>=50:stocks[s]=a
  except Exception as e:print('skip',s,str(e)[:100])
  if i%10==0:time.sleep(1)
 indices={}
 for name,t in INDEXES.items():
  a=get(t)
  if a:
   c=[x['c'] for x in a];indices[name]={'c':c[-1],'prev':c[-2] if len(c)>1 else None,'d':a[-1]['d'],'ema50':ema(c,50)}
 dates=[a[-1]['d'] for a in stocks.values() if a]
 payload={'schema':1,'asOf':max(dates) if dates else datetime.date.today().isoformat(),'generatedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'provider':'Yahoo Finance chart data via yfinance','mode':'END_OF_DAY','indices':indices,'stocks':stocks}
 Path('market-data.json').write_text(json.dumps(payload,separators=(',',':')))
 print('Published',len(stocks),'symbols',payload['asOf'])
if __name__=='__main__':main()
