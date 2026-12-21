'use strict';
// Windows memory access for Live position: READ-ONLY by construction.
// The process is opened with PROCESS_VM_READ | PROCESS_QUERY_LIMITED_INFORMATION only (no write, no operation rights),
// and the only calls bound are OpenProcess, CloseHandle, VirtualQueryEx and ReadProcessMemory.
// Only private read-write memory is scanned (where game objects live); code and mapped files are skipped.
const { execFile } = require('child_process');

const PROCESS_VM_READ = 0x0010;
const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
const MEM_COMMIT = 0x1000;
const MEM_PRIVATE = 0x20000;
const PAGE_READWRITE = 0x04;
const PAGE_GUARD = 0x100;
const MAX_ADDRESS = 0x7fffffffffff;
const EXE = 'enshrouded.exe';

function loadLiveMem(platform = process.platform) {
  if (platform !== 'win32') return null;
  try {
    const koffi = require('koffi');
    const k32 = koffi.load('kernel32.dll');
    const MBI = koffi.struct('C33_MEMORY_BASIC_INFORMATION', {
      BaseAddress: 'uint64', AllocationBase: 'uint64', AllocationProtect: 'uint32', PartitionId: 'uint16',
      RegionSize: 'uint64', State: 'uint32', Protect: 'uint32', Type: 'uint32',
    });
    const OpenProcess = k32.func('void * __stdcall OpenProcess(uint32 dwDesiredAccess, bool bInheritHandle, uint32 dwProcessId)');
    const CloseHandle = k32.func('bool __stdcall CloseHandle(void *hObject)');
    const VirtualQueryEx = k32.func('size_t __stdcall VirtualQueryEx(void *hProcess, uint64 lpAddress, _Out_ C33_MEMORY_BASIC_INFORMATION *lpBuffer, size_t dwLength)');
    const ReadProcessMemory = k32.func('bool __stdcall ReadProcessMemory(void *hProcess, uint64 lpBaseAddress, _Out_ uint8_t *lpBuffer, size_t nSize, void *lpNumberOfBytesRead)');
    const mbiSize = koffi.sizeof(MBI);

    return {
      findPid: () => new Promise((resolve) => {
        execFile('tasklist', ['/FI', `IMAGENAME eq ${EXE}`, '/FO', 'CSV', '/NH'], { windowsHide: true, timeout: 5000 }, (err, out) => {
          if (err) return resolve(null);
          const m = new RegExp(`^"${EXE}","(\\d+)"`, 'im').exec(String(out));
          resolve(m ? Number(m[1]) : null);
        });
      }),
      open: (pid) => OpenProcess(PROCESS_VM_READ | PROCESS_QUERY_LIMITED_INFORMATION, false, pid) || null,
      close: (h) => { try { CloseHandle(h); } catch { /* already closed */ } },
      *regions(h) {
        let addr = 0;
        while (addr < MAX_ADDRESS) {
          const mbi = {};
          if (!VirtualQueryEx(h, addr, mbi, mbiSize)) break;
          const base = Number(mbi.BaseAddress), size = Number(mbi.RegionSize);
          if (!size) break;
          if (mbi.State === MEM_COMMIT && mbi.Type === MEM_PRIVATE && (mbi.Protect & 0xff) === PAGE_READWRITE && !(mbi.Protect & PAGE_GUARD)) yield { base, size };
          addr = base + size;
        }
      },
      read: (h, addr, size) => {
        const buf = Buffer.alloc(size);
        try { return ReadProcessMemory(h, addr, buf, size, null) ? buf : null; } catch { return null; }
      },
    };
  } catch (e) {
    console.warn('live position: memory access not available', e && e.message);
    return null;
  }
}

module.exports = { loadLiveMem, EXE };
