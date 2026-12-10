# How to run

You need CMake 3.20 or newer and a C++17 compiler (`g++` or `clang++`). `minic run` and `minic build` call that same compiler to turn a Mini program into a native executable.

From the repository root:

```
cd MiniLang/language-extension
cmake -S . -B build
cmake --build build
./build/minic run inputs/acceptance.mini
```

`./build/minic --help` lists the other commands (`tokens`, `ast`, `lower`, `check`, `cpp`, `build`).

`CHECK_PROJECT.py` checks the output of the while-loop changes. It runs `minic` on each while program in `inputs/` and compares stdout, stderr, and the exit status with `checks/CASES.json`:

- `while_count.mini` prints `0`, `1`, and `2`.
- `while_nested.mini` prints `0`, `1`, `10`, and `11`.
- `while_zero.mini` prints `5` and does not print `99`, because the condition is already false.
- `while_once.mini` (a while nested in a for) prints `10`, `20`, `21`, and `7`. The first for step does not enter the while.
- `while_missing_brace.mini` exits with status 1 and reports `parse: expected '{' before 'while' body`.
- `while_bad_condition.mini` exits with status 1 and reports `runtime: loop condition must be bool`.

It also reruns `starting_point.mini`, which still prints `7` then `nil`, so a while change does not break the existing program.

```
python3 CHECK_PROJECT.py --mode solution --compiler build/minic
```

Each case prints `PASS` when the output matches and `FAIL` with the mismatch when it does not. The checker passes only when every case matches.
