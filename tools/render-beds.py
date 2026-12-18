"""Render the three original NightDesk loop scores. Requires numpy, scipy and ffmpeg."""
import subprocess
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt

RATE = 24000
OUTPUT = Path(__file__).resolve().parents[1]/'app'/'public'/'music'
OUTPUT.mkdir(parents=True,exist_ok=True)


def render(song,tempo,chords,phrases,style):
    beat=60/tempo
    size=round(len(chords)*4*beat*RATE)
    score=np.zeros(size,dtype='float64')
    rng=np.random.default_rng(510+style)

    def stamp(start,signal):
        j=round(start*RATE)%size
        n=min(size-j,len(signal))
        score[j:j+n]+=signal[:n]
        if n<len(signal):
            score[:len(signal)-n]+=signal[n:]

    def note(pitch,pos,level,length=2,color='felt'):
        t=np.arange(round((length*beat+3)*RATE))/RATE
        freq=440*2**((pitch-69)/12)
        phase=2*np.pi*freq*t
        if color=='reed':
            tone=np.sin(phase+.06*np.sin(29*t))+np.sin(phase*1.997)*.16+np.sin(phase*3.004)*.065
            tone*=.78+.22*np.sin(2.8*t+pos)
            env=(1-np.exp(-t*1.6))**2*np.exp(-np.maximum(t-length*beat+.2,0)*1.55)
        elif color=='bass':
            tone=np.sin(phase)+.23*np.sin(2*phase)*np.exp(-2*t)+.09*np.sin(3*phase)*np.exp(-4*t)
            env=(1-np.exp(-t*54))*np.exp(-t*.82-np.maximum(t-length*beat,0)*3)
        else:
            pluck=color=='pluck'
            tone=np.zeros_like(t)
            for n,amp in enumerate((1,.37,.17,.095,.045,.021),start=1):
                partial=n*(1+.000115*(n*n-1))
                tone+=amp*np.cos(phase*partial+n*.9)*np.exp(-t*(n-1)*1.25)
            tone+=.23*np.cos(phase*1.002+.45)*np.exp(-t*.22)
            noise=sosfilt(butter(2,1900,fs=RATE,output='sos'),rng.standard_normal(len(t)))
            tone+=noise*.11*np.exp(-t*59)
            env=(1-np.exp(-t*(140 if pluck else 61)))*np.exp(-t*(3.1 if pluck else .93)-np.maximum(t-length*beat,0)*3.2)
        env[-1800:]*=np.linspace(1,0,1800)
        stamp(pos*beat+rng.uniform(-.012,.012),tone*env*level*rng.uniform(.88,1.05))

    for bar,c in enumerate(chords):
        start=bar*4
        note(c[0],start,.37,3.1,'bass')
        for i,p in enumerate(c[1:]):
            note(p,start+i*.047,.061 if style!=1 else .092,3.65,'reed')
        if style==2:
            note(c[0]+7,start+2.52,.25,.78,'bass')
            for offset in (.68,2.04,3.61) if bar%4!=3 else (.69,2.05):
                for n,p in enumerate(c[1:4]):
                    note(p,start+offset+n*.026,.17,.42,'pluck')
            for j in range(4):
                t=np.arange(4600)/RATE
                brush=sosfilt(butter(2,[2650,5200],btype='bandpass',fs=RATE,output='sos'),rng.standard_normal(len(t)))
                stamp((start+j+.63)*beat,brush*.044*(1-np.exp(-t*76))*np.exp(-t*32))
        else:
            note(c[1],start+.12,.22,2.2)
            slots=(1.55,2.15,3.35) if style==0 else (1.0,3.02)
            for i,s in enumerate(slots):
                if bar%4==3 and i>0:continue
                note(c[2+(i+bar)%3],start+s,.137 if style==0 else .112,1.48,'felt' if style==0 else 'pluck')
        for offset,p,level,length in phrases[bar%len(phrases)]:
            note(p,start+offset,level,length)

    # Periodic convolution retains both release tails and room reflections across the splice.
    t=np.arange(round(3.1*RATE))/RATE
    ir=rng.standard_normal(len(t))*np.exp(-t*(2.6 if style!=1 else 1.65))
    ir=sosfilt(butter(2,3600,fs=RATE,output='sos'),ir)
    ir*=np.minimum(1,t*23)
    ir/=np.linalg.norm(ir)
    wet=np.fft.irfft(np.fft.rfft(score)*np.fft.rfft(ir,n=size),n=size)
    mix=score+wet*(.11 if style==2 else .21)
    mix+=np.roll(score,round(.49*beat*RATE))*.046
    mix/=np.max(np.abs(mix))
    rms=np.sqrt(np.mean(mix**2))
    mix*=min(.83,.101/rms)
    dst=OUTPUT/(song+'.mp3')
    subprocess.run(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-f','f32le','-ar',str(RATE),'-ac','1',
        '-i','pipe:0','-c:a','libmp3lame','-b:a','96k','-map_metadata','-1','-y',str(dst)],
        check=True,input=mix.astype('<f4').tobytes())
    print(song,round(size/RATE,2),'sec',dst.stat().st_size,'bytes',flush=True)


# A quiet major ninth theme. Each eight-bar turn leaves a little more room.
water=[[38,50,57,61,64],[37,52,57,59,64],[35,50,54,57,62],[33,52,57,59,61],
       [31,50,54,59,62],[42,49,52,57,61],[40,50,55,59,62],[33,52,55,59,62]]
river=[[(.54,69,.39,1.7),(2.53,66,.31,1)],[(.03,64,.38,2.8)],[(1,62,.3,1.2),(2.55,66,.29,1.2),(3.55,69,.24,.65)],[],
       [(0,71,.34,1.4),(1.5,69,.32,.9),(2.52,66,.28,.8)],[(.4,64,.34,1.8),(3.5,61,.19,.7)],[(0,62,.34,2.9)],[],
       [(1,66,.35,1.2),(2.49,69,.31,1.8)],[(1.1,73,.32,2.1)],[(.08,71,.32,1.45),(1.6,69,.24,.84),(3.05,66,.26,.8)],
       [(.5,64,.32,2.25)],[(1,62,.34,1.6),(3,59,.26,.8)],[(.53,61,.29,1.9)],[(.06,59,.27,2.8)],[]]
render('waterlight',68,water*3,river,0)

# A minor-second echo without a hard impact or jump scare.
moss=[[35,47,54,57,62],[35,47,54,58,61],[31,50,54,59,62],[30,49,54,57,61],
      [28,47,52,55,59],[31,47,54,59,62],[37,49,52,55,59],[30,49,54,58,61]]
fog=[[(.09,74,.22,1.6),(1.58,73,.21,1.6)],[],[(2.6,71,.23,2.2)],[(1.5,66,.21,1.1)],
     [],[(.25,62,.21,1.3),(2.25,61,.20,1.6)],[(.18,59,.26,2.5)],[],
     [(1.5,66,.21,1.4),(3.5,69,.16,1.4)],[(1.12,70,.21,1.9)],[(0,71,.23,1.5)],[],
     [(2.25,67,.22,1.6)],[(.6,66,.22,1.8)],[(.07,64,.23,1.7),(1.54,61,.19,1.3)],[]]
render('lantern',60,moss*3,fog,1)

talk=[[36,52,55,59,62],[33,48,52,55,59],[38,53,57,60,64],[31,50,53,57,59],
      [40,52,55,59,62],[33,52,55,58,61],[38,53,57,60,64],[31,50,53,57,59]]
street=[[(.02,67,.38,.45),(.61,69,.26,.4),(1.62,71,.32,1.8)],[(.65,67,.36,.8),(2.66,64,.31,1.1)],
        [(1.62,65,.35,.5),(2.05,69,.25,.6),(3.04,72,.33,1.6)],[],
        [(0,71,.32,.9),(1.6,67,.26,.6),(2.62,64,.28,.65)],[(1.04,61,.31,1.9)],
        [(0,62,.31,1.45),(2.58,65,.26,.7),(3.0,64,.21,.88)],[],
        [(.65,64,.32,.88),(1.67,67,.32,.9),(3.0,71,.34,1.3)],[(.67,72,.34,1.4),(3.0,64,.26,.8)],
        [(1.05,69,.28,1.9)],[(.01,67,.32,.8),(1.65,65,.26,.8)],[(.05,64,.3,1.6)],[],
        [(0,65,.3,.72),(.65,64,.28,.8),(2.05,62,.26,1.6)],[]]
render('sundown',94,talk*4,street,2)
