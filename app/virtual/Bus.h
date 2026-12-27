#pragma once
#define WIN32_LEAN_AND_MEAN
#include <windows.h>

constexpr wchar_t BUS_NAME[]=L"Local\\NightDesk.Capture.7ee43f99.v1";
constexpr DWORD VIDEO_BYTES=1280*720*3, PCM_BYTES=3840, BLOCKS=64;
struct Bus {
 volatile LONG active, generation, width, videoSequence, audioSequence;
 volatile DWORD videoTime, audioTime;
 BYTE pixels[2][VIDEO_BYTES];
 BYTE pcm[BLOCKS][PCM_BYTES];
};
