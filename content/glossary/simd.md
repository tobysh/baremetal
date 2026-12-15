---
related: register, alignment, byte, compiler, carry-flag
---
SIMD stands for *single instruction, multiple data*: one instruction that performs the same operation on several values at once. Instead of adding two numbers, a SIMD add might add sixteen pairs of bytes, eight pairs of 32-bit integers, or four pairs of doubles in the same time.

## SIMD on x86-64

x86 CPUs have grown several generations of vector instructions, each with wider registers:

| Extension | Registers | Width |
|---|---|---|
| SSE, SSE2 (always present on x86-64) | `xmm0`–`xmm15` | 128 bits |
| AVX, AVX2 | `ymm0`–`ymm15` | 256 bits |
| AVX-512 | `zmm0`–`zmm31` | 512 bits |

A 128-bit `xmm` register holds 16 bytes, 8 shorts, 4 ints or floats, or 2 longs or doubles, called *lanes*. `paddd xmm0, xmm1` adds four pairs of 32-bit integers in one instruction.

## An example

Summing an array one element at a time does one add per element. With SSE2 the loop does four:

```c
#include <emmintrin.h>

int sum(const int *a, size_t n) {   // assumes n is a multiple of 4
    __m128i acc = _mm_setzero_si128();
    for (size_t i = 0; i < n; i += 4)
        acc = _mm_add_epi32(acc, _mm_loadu_si128((const __m128i *)(a + i)));
    int lanes[4];
    _mm_storeu_si128((__m128i *)lanes, acc);
    return lanes[0] + lanes[1] + lanes[2] + lanes[3];
}
```

The functions starting `_mm_` are *intrinsics*: C functions that map directly to single instructions.

## You often get it for free

Optimising compilers *auto-vectorise* simple loops at `-O2` or `-O3`. Writing loops with simple bounds, no aliasing between pointers (`restrict` in C), and no branches inside makes this much more likely. Check with Compiler Explorer or `objdump -d` whether you got `paddd` or plain `add`.

## Where SIMD shines

Byte searching (`memchr` and `strlen` in glibc use it), checksums and hashing, image and audio processing, compression, cryptography (AES has dedicated instructions), and JSON parsing at gigabytes per second.

## Common mistakes

- **Aligned loads on unaligned data.** `movaps` and `_mm_load_si128` fault unless the address is 16-byte aligned; use the unaligned versions (`movups`, `_mm_loadu_si128`) when unsure.
- **Forgetting the leftover elements** when the length isn't a multiple of the lane count.
- **Assuming AVX is available.** Check CPU features at run time, or build only for the baseline.

## Where you'll meet it

The SIMD lesson in the assembly courses, the C performance course, and fast hashing and searching in the systems courses.
