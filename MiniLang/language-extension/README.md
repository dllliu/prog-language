# How to run

You need CMake 3.20 or newer and a C++17 compiler (`g++` or `clang++`). `minic run` and `minic build` call that same compiler to turn a Mini program into a native executable.

From the repository root:

```
cd MiniLang/language-extension
cmake -S . -B build
cmake --build build
./build/minic run inputs/acceptance.mini
```

`./build/minic --help` lists the other commands (`tokens`, `ast`, `lower`, `check`, `cpp`, `build`). To check the compiler against the supplied cases:

```
python3 CHECK_PROJECT.py --mode solution --compiler build/minic
```
