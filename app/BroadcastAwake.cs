// Hold the idle timers only while the local controller owns this pipe.
// No power-plan writes, simulated input, away mode or prevention of manual sleep.
using System;
using System.Runtime.InteropServices;

static class BroadcastAwake {
    [DllImport("kernel32.dll")]
    static extern uint SetThreadExecutionState(uint state);
    const uint Continuous = 0x80000000, SystemRequired = 1, DisplayRequired = 2;

    static int Main(){
        if(SetThreadExecutionState(Continuous | SystemRequired | DisplayRequired)==0)return 1;
        try{
            Console.Out.WriteLine("AWAKE");
            Console.Out.Flush();
            Console.OpenStandardInput().ReadByte();
        }
        finally{SetThreadExecutionState(Continuous);}
        return 0;
    }
}
