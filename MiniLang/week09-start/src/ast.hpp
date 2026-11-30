/*
 * Educational Mini compiler.
 * Demonstrates the translation pipeline for documented Mini 1.0 programs.
 * Diagnostics and edge-case handling are intentionally limited.
 * See the project specification and documented limitations.
 */

#pragma once

#include "source.hpp"

#include <cstddef>
#include <memory>
#include <optional>
#include <string>
#include <variant>
#include <vector>

namespace mini {

using FunctionId = std::size_t;
using SymbolId = std::size_t;

struct NumberExpression {
  double value;
};

struct StringExpression {
  std::string value;
};

struct BoolExpression {
  bool value;
};

struct NilExpression {};

struct VariableExpression {
  std::string name;
  std::optional<SymbolId> resolved_id;
};

enum class UnaryOperator {
  LogicalNot,
  Negate,
};

enum class BinaryOperator {
  Add,
  Subtract,
  Multiply,
  Less,
  LessEqual,
  Greater,
  GreaterEqual,
  Equal,
  NotEqual,
  LogicalAnd,
  LogicalOr,
};

struct Expression;
using ExpressionPtr = std::unique_ptr<Expression>;

struct GroupingExpression {
  ExpressionPtr expression;
};

struct UnaryExpression {
  UnaryOperator operation;
  ExpressionPtr operand;
};

struct BinaryExpression {
  BinaryOperator operation;
  ExpressionPtr left;
  ExpressionPtr right;
};

struct CallExpression {
  std::string name;
  SourceSpan name_span;
  std::vector<Expression> arguments;
  std::optional<FunctionId> resolved_id;
};

struct Expression {
  SourceSpan span;
  std::variant<NumberExpression, StringExpression, BoolExpression,
               NilExpression, VariableExpression, GroupingExpression,
               UnaryExpression, BinaryExpression, CallExpression>
      node;
};

struct PrintStatement {
  Expression expression;
};

struct ReturnStatement {
  Expression expression;
};

struct VarStatement {
  std::string name;
  SourceSpan name_span;
  Expression initializer;
  std::optional<SymbolId> resolved_id;
};

struct AssignmentStatement {
  std::string name;
  SourceSpan name_span;
  Expression value;
  std::optional<SymbolId> resolved_id;
};

struct ExpressionStatement {
  Expression expression;
};

struct Statement;
using StatementPtr = std::unique_ptr<Statement>;

struct BlockStatement {
  std::vector<Statement> statements;
};

struct IfStatement {
  Expression condition;
  StatementPtr then_branch;
  StatementPtr else_branch;
};

struct ForStatement {
  StatementPtr initializer;
  Expression condition;
  StatementPtr update;
  StatementPtr body;
};

struct WhileStatement {
  Expression condition;
  StatementPtr body;
};

struct Statement {
  SourceSpan span;
  std::variant<PrintStatement, ReturnStatement, VarStatement, AssignmentStatement,
               ExpressionStatement, BlockStatement, IfStatement, ForStatement,
               WhileStatement>
      node;
};

struct Parameter {
  std::string name;
  SourceSpan name_span;
  std::optional<SymbolId> resolved_id;
};

struct FunctionDeclaration {
  std::string name;
  SourceSpan name_span;
  std::vector<Statement> body;
  std::optional<FunctionId> resolved_id;
  std::vector<Parameter> parameters;
};

struct Program {
  std::vector<FunctionDeclaration> functions;
};

std::string formatAst(const Program &program);

} // namespace mini
