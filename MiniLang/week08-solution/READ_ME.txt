STAGE 08 SOLUTION GUIDE — Lowering for loops while preserving scope

This exercise builds on control-flow theory.

1. WHAT THIS SOLUTION COMPLETES

Read this guide after trying the task, then compare your complete
lowerStatement method with this solution. You implement recursive traversal
of blocks and if branches, the entire for-to-while rewrite, and preservation
of ordinary statements. Remove the TODO throw/comments and unused stdexcept
include. ASSIGNMENT.txt describes every input; PROJECT_DOCUMENTATION.pdf
explains the surrounding compiler and source files.

The start can parse blocks, if and for but deliberately stops when lowering
reaches one. The baseline contains a plain print, which passes through the
method unchanged and prints 7. A successful baseline demonstrates a working
compiler pipeline without claiming that the recursive lowering task is done.

2. WHAT YOUR STARTING PROJECT ALREADY DOES

Your project includes IfStatement, ForStatement and internal WhileStatement
nodes, parsing and formatting, name traversal and generated control flow.
Numeric expressions and outward name lookup work. The runtime checks Boolean
conditions. These interfaces already accept the tree your method will return.

A for has a var initializer, condition and assignment update; all are required.
Its body is a block. The initializer and condition have semicolon separators;
the update has no trailing semicolon before ). if and optional else also
require blocks. Public while, break and continue are outside this language.
There is still only one parameterless main; general functions arrive next.

Program stores main_body. The supplied lower() takes that Program by value,
calls lowerStatements on its body and returns the tree. lowerStatements walks
a vector and replaces each statement with lowerStatement's returned value.
Your method and that helper call each other recursively. The resolver and
generator accept internal while but reject an unlowered ForStatement.

3. THE COMPLETE RECURSIVE METHOD

The start has one guard rejecting BlockStatement, IfStatement and ForStatement,
then a pass-through return. Replace it with three type-specific handlers:

  Node                  Action
  BlockStatement        Lower its statements and return the same block.
  IfStatement           Lower then, lower else if present, return the same if.
  ForStatement          Return a newly constructed scoped block/while tree.
  Every other node      Return the original statement unchanged.

Use std::get_if to access each node's fields. A block calls lowerStatements;
do not remove the block itself. An if moves each owned branch through
lowerStatement and assigns the returned Statement back into that pointer.
Check else_branch for nullptr before dereferencing it. Transform both syntax
branches even when the condition is a literal true or false: lowering does
not execute the condition. Return from each completed handler.

The for handler is the main structural rewrite:
  1. Save the loop span and move out initializer, condition and update.
  2. Recursively lower the moved original body.
  3. Put that whole body block, then update, in a synthetic body vector.
  4. Wrap the vector in BlockStatement and an owning Statement pointer.
  5. Build WhileStatement from the moved condition and that owned body.
  6. Put initializer, then while, in an outer vector and return it as a block.

Use the saved loop span for generated statements. std::make_unique creates
owned statement children; std::move transfers the existing AST components.
The signature, helper and public entry point stay supplied. Remove the TODO
std::logic_error and now-unused #include <stdexcept>, but keep memory, utility
and vector. Do not change previously completed resolver or expression code.

4. EXECUTION ORDER IS ENCODED IN TREE ORDER

The outer block begins with the initializer, which executes once. Its next
statement is while. Before each iteration, the generated loop evaluates the
condition and requires a Boolean. A false condition skips both body and update.
A true condition executes the original body block, then the update, then
returns to the next condition check. This is the meaning of the for statement.

The compiler's lowerer does not execute an iteration. It visits syntax once
and constructs a representation that preserves this later runtime behavior.
Likewise std::move transfers compiler-node ownership, not a Mini numeric value.
Once moved, use the newly owning structure rather than reading the old local.
Copying these unique_ptr-owned trees is neither necessary nor the intended API.

The existing generator emits while (true) and a conditional C++ break. Those
words in generated C++ do not become accepted public Mini syntax. Their purpose
is to keep condition computation inside the loop on every iteration.
The existing resolver later annotates names; it does not simulate the counter.

5. TWO SEMANTIC SCOPE BOUNDARIES, THREE BLOCK NODES

The transform creates an outer block, a synthetic while-body block and the
preserved original body block. The outer block owns the initializer variable
for the whole loop, so that variable cannot be used after the loop.
The original body block separately contains its local declarations, so they
cannot capture the update placed after that block in the synthetic body.

These are the two essential scope boundaries even though the resulting AST
has three block nodes. Flattening the source body loses the second boundary.
The update must resolve the iterator from the loop header, not an inner
variable declared with the same spelling. Names are resolved after lowering,
so changing the nesting changes which declaration an occurrence can find.

inputs/shadow.mini deliberately declares body-local i = 99. The correct tree
prints 99 twice while the header i progresses from 0 to 2. A separate outer
rounds counter bounds this diagnostic input at three iterations if a faulty
flattening captures the update. It is test scaffolding, not part of lowering.
The checker also uses a timeout because an incorrect edit can still prevent
the loop from making progress. Do not replace scope preservation with that counter.

6. TRACE THE ACCEPTANCE PROGRAM

inputs/acceptance.mini contains:
  fun main() {
    for (var i = 0; i < 3; i = i + 1) { print i; }
  }

The parsed tree has for with initializer, condition, update and block body.
After completion, the schematic structure is:
  outer block
    var i = 0
    while condition i < 3
      synthetic body block
        original body block: print i
        update i = i + 1

This is explanatory notation, not executable Mini or the exact dump format.
ast always prints the parsed for because every CLI command starts afresh.
lower prints parenthesized core blocks and while; it contains no for node.
At runtime, print sees 0, 1 and 2. After the third update i is 3, the condition
is false and the loop exits. None of these numbers is computed by lowering.

7. BUILD AND REPRODUCE THE CHECKPOINT

Use your existing build or IDE for this stage; after changing C++ run:
  cmake --build <your-build-directory> --config Debug
The following commands assume ./build/minic. Replace it with your actual
executable path and run from the package root, beside CMakeLists.txt.

Before editing:
  ./build/minic run inputs/starting_point.mini
  python3 CHECK_PROJECT.py --mode start --compiler ./build/minic

After editing and rebuilding, or using the supplied solution:
  ./build/minic ast inputs/acceptance.mini
  ./build/minic lower inputs/acceptance.mini
  ./build/minic check inputs/acceptance.mini
  ./build/minic cpp inputs/acceptance.mini
  ./build/minic run inputs/acceptance.mini
  python3 CHECK_PROJECT.py --mode solution --compiler ./build/minic

The plain-print baseline prints 7 and exits 0 in both versions. In the start,
acceptance ast succeeds, but lower/check/cpp/run have empty stdout, exit 70,
and exactly this stderr line:
  internal: TODO WEEK08: implement recursive statement lowering
This intentional std::logic_error takes the compiler's internal-error path.
It does not say that the source for syntax is invalid or that CMake is broken.
After completion check is silent, exit 0; cpp emits C++ text; run prints 0,
1 and 2 on separate newline-terminated lines and exits 0.

8. EXPECTED RESULTS AND WHAT THEY DISTINGUISH

The checker has fourteen checks over nine provided inputs. checks/CASES.json holds
the exact process expectations; ASSIGNMENT.txt shows every complete input.

  Input / command              Untouched start      Completed project
  starting_point / run         7; exit 0            same ordinary print
  acceptance / ast             parsed for; exit 0   same parsed for
  acceptance / lower           TODO; exit 70        core blocks/while
  acceptance / check           TODO; exit 70        silent; exit 0
  acceptance / cpp             TODO; exit 70        while and condition code
  acceptance / run             TODO; exit 70        0, 1, 2; exit 0
  shadow / run                 TODO; exit 70        99, 99; exit 0
  outside / check              TODO; exit 70        unknown variable i; exit 1
  nested / run                 TODO; exit 70        0, 1, 10, 11; exit 0
  zero_iterations / run        TODO; exit 70        only 9; exit 0
  for_in_if / lower            TODO; exit 70        while in both branches
  for_in_if / run              TODO; exit 70        0, 1; exit 0
  block / run                  TODO; exit 70        7; exit 0
  branch / run                 TODO; exit 70        7; exit 0

inputs/outside.mini rejects the whole program during name resolution, before its
loop can print anything. nested.mini combines two loops and if/else; it checks
that your recursive body visit reaches every nested construct. zero_iterations.mini
starts with a false condition and therefore must not print the loop body's 99.
for_in_if.mini places a loop in each branch. The lowered tree must contain
both internal while nodes, although only the true branch executes and prints
0 and 1. block.mini isolates block traversal; branch.mini isolates if/else.
branch.mini also has a false if without else, covering the null-pointer case.
All expected run outputs have newlines; success stderr is empty.

A checker PASS means expected failures matched too. A start-mode PASS is the
correct starting state, not a solved exercise. After the solution checks pass,
inspect recursion, ownership and the scope structure in your transformed tree.
Python runs the optional checker; it is not needed to build the C++ compiler.

9. WHAT COMES NEXT

In Stage09 we will work with named functions, parameters, calls and return
values. We will use a starting project where Program owns a collection of
functions and lowering visits each body. The parser, resolver and generator
will use that representation; the exercise will complete parameter emission,
ordered argument emission and explicit returns. You do not add functions here.

You should now be able to explain the recursive visitor, execution order and both
scope boundaries using the transformed tree. Keep the nested body block
intact, even when a simple counter example appears to run without it.
Division and string concatenation remain outside this task, and the public
grammar still excludes while, break and continue.
