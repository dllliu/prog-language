CXX = g++
CXXFLAGS = -std=c++17 -Wall -Wextra -Wpedantic -I./src -I.

SRCS = src/ast.cpp src/cli.cpp src/codegen.cpp src/diagnostics.cpp \
       src/driver.cpp src/host_compiler.cpp src/lexer.cpp src/lower.cpp \
       src/number_format.cpp src/parser.cpp src/resolver.cpp \
       src/source.cpp src/token.cpp

OBJS = $(SRCS:.cpp=.o)

all: minic

# Rule to substitute @MINI_CONFIGURED_MSVC@ with false for GCC
mini_build_config.hpp: src/build_config.hpp.in
	sed 's/@MINI_CONFIGURED_MSVC@/false/g' $< > $@

# Ensure headers/objects depend on the generated file
$(OBJS) src/main.o: mini_build_config.hpp

minic: $(OBJS) src/main.o
	$(CXX) $(CXXFLAGS) -o $@ $^

%.o: %.cpp
	$(CXX) $(CXXFLAGS) -c $< -o $@

clean:
	rm -f $(OBJS) src/main.o minic mini_build_config.hpp