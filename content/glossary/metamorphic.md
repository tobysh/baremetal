---
related: polymorphic, packed-executable, static-analysis, sandbox-evasion, compiler
---
Metamorphic code rewrites its own instructions into different but equivalent ones each time it reproduces. Unlike polymorphic code, there's no encrypted body that stays the same underneath: every generation is a genuinely different program that behaves the same way. That makes it among the hardest kinds of malware to detect with signatures.

## How it works

A metamorphic engine is effectively a small compiler that works on the malware's own machine code. For each new copy it:

1. **disassembles** its own code into an internal representation
2. **transforms** it with semantics-preserving rewrites:
   - substituting equivalent instruction sequences (`add eax, 1` ↔ `inc eax` ↔ `sub eax, -1`)
   - reassigning registers
   - reordering independent instructions and whole blocks, joined with jumps
   - inserting dead code and opaque branches whose outcome is always the same
   - splitting or merging functions
3. **reassembles** the result into new machine code

Because the engine must also transform itself, it's a complex piece of code, and bugs or size growth across generations have made truly metamorphic malware relatively rare.

## Polymorphic versus metamorphic

| | Polymorphic | Metamorphic |
|---|---|---|
| what changes | decryptor stub and encryption key | the entire body |
| constant core | yes, once decrypted | no |
| defeated by | emulating until decryption, then scanning | much harder: no constant form to scan |
| complexity | moderate | high: needs a disassembler and rewriter |

## How it's detected

Since no stable byte pattern exists anywhere, detection relies on what can't change:

- **behaviour:** the same files, registry keys, network activity and process actions in every generation
- **semantic analysis:** normalising code (removing junk, undoing substitutions) to a canonical form before comparison
- **structural similarity:** control-flow graph comparison, which survives some rewriting
- **artefacts of the engine itself**, which also has to be present in every copy

## The broader lesson

Metamorphism shows why modern defence doesn't rest on signatures alone. Endpoint detection products combine behavioural monitoring, memory analysis, reputation and machine-learning models precisely because the same behaviour can be expressed in endless forms of code. The same is true in legitimate software: compilers at different optimisation levels turn one source file into very different machine code.

## Where you'll meet it

The metamorphic code lesson in the malware course, behaviour-based rules in the detection course, and instruction equivalences you'll recognise from the assembly courses.
