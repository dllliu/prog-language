/*
 * Educational Mini compiler.
 * Demonstrates the translation pipeline for documented Mini 1.0 programs.
 * Diagnostics and edge-case handling are intentionally limited.
 * See the project specification and documented limitations.
 */

#include "ast.hpp"

#include "number_format.hpp"

#include <iomanip>
#include <sstream>
#include <string_view>

namespace mini {
namespace {

std::string_view unaryOperatorLexeme(const UnaryOperator operation) noexcept {
  switch (operation) {
  case UnaryOperator::LogicalNot:
    return "!";
  case UnaryOperator::Negate:
    return "-";
  }
  return "?";
}

std::string_view binaryOperatorLexeme(const BinaryOperator operation) noexcept {
  switch (operation) {
  case BinaryOperator::Add:
    return "+";
  case BinaryOperator::Subtract:
    return "-";
  case BinaryOperator::Multiply:
    return "*";
  case BinaryOperator::Less:
    return "<";
  case BinaryOperator::LessEqual:
    return "<=";
  case BinaryOperator::Greater:
    return ">";
  case BinaryOperator::GreaterEqual:
    return ">=";
  case BinaryOperator::Equal:
    return "==";
  case BinaryOperator::NotEqual:
    return "!=";
  case BinaryOperator::LogicalAnd:
    return "and";
  case BinaryOperator::LogicalOr:
    return "or";
  }
  return "?";
}

void formatExpression(std::ostringstream &output, const Expression &expression) {
  if (const auto *number = std::get_if<NumberExpression>(&expression.node)) {
    output << "(number " << formatNumberForDisplay(number->value) << ')';
    return;
  }
  if (const auto *string = std::get_if<StringExpression>(&expression.node)) {
    output << "(string " << std::quoted(string->value) << ')';
    return;
  }
  if (const auto *boolean = std::get_if<BoolExpression>(&expression.node)) {
    output << "(bool " << (boolean->value ? "true" : "false") << ')';
    return;
  }
  if (std::holds_alternative<NilExpression>(expression.node)) {
    output << "(nil)";
    return;
  }
  if (const auto *variable =
          std::get_if<VariableExpression>(&expression.node)) {
    output << "(variable " << variable->name << ')';
    return;
  }
  if (const auto *call = std::get_if<CallExpression>(&expression.node)) {
    output << "(call " << call->name;
    for (const auto &argument : call->arguments) {
      output << ' ';
      formatExpression(output, argument);
    }
    output << ')';
    return;
  }
  if (const auto *grouping =
          std::get_if<GroupingExpression>(&expression.node)) {
    output << "(group ";
    formatExpression(output, *grouping->expression);
    output << ')';
    return;
  }
  if (const auto *unary = std::get_if<UnaryExpression>(&expression.node)) {
    output << "(unary " << unaryOperatorLexeme(unary->operation) << ' ';
    formatExpression(output, *unary->operand);
    output << ')';
    return;
  }
  if (const auto *binary = std::get_if<BinaryExpression>(&expression.node)) {
    output << "(binary " << binaryOperatorLexeme(binary->operation) << ' ';
    formatExpression(output, *binary->left);
    output << ' ';
    formatExpression(output, *binary->right);
    output << ')';
  }
}

void formatStatement(std::ostringstream &output, const Statement &statement,
                     const std::size_t indentation) {
  output << std::string(indentation, ' ');
  if (const auto *print = std::get_if<PrintStatement>(&statement.node)) {
    output << "(print ";
    formatExpression(output, print->expression);
    output << ')';
    return;
  }
  if (const auto *result = std::get_if<ReturnStatement>(&statement.node)) {
    output << "(return ";
    formatExpression(output, result->expression);
    output << ')';
    return;
  }
  if (const auto *variable = std::get_if<VarStatement>(&statement.node)) {
    output << "(var " << variable->name << ' ';
    formatExpression(output, variable->initializer);
    output << ')';
    return;
  }
  if (const auto *assignment =
          std::get_if<AssignmentStatement>(&statement.node)) {
    output << "(assign " << assignment->name << ' ';
    formatExpression(output, assignment->value);
    output << ')';
    return;
  }
  if (const auto *expression =
          std::get_if<ExpressionStatement>(&statement.node)) {
    output << "(expr ";
    formatExpression(output, expression->expression);
    output << ')';
    return;
  }
  if (const auto *block = std::get_if<BlockStatement>(&statement.node)) {
    output << "(block";
    if (block->statements.empty()) {
      output << ')';
      return;
    }
    for (const auto &nested : block->statements) {
      output << '\n';
      formatStatement(output, nested, indentation + 2);
    }
    output << '\n' << std::string(indentation, ' ') << ')';
    return;
  }
  if (const auto *conditional = std::get_if<IfStatement>(&statement.node)) {
    output << "(if ";
    formatExpression(output, conditional->condition);
    output << '\n';
    formatStatement(output, *conditional->then_branch, indentation + 2);
    if (conditional->else_branch != nullptr) {
      output << '\n';
      formatStatement(output, *conditional->else_branch, indentation + 2);
    }
    output << '\n' << std::string(indentation, ' ') << ')';
    return;
  }
  if (const auto *loop = std::get_if<ForStatement>(&statement.node)) {
    output << "(for\n";
    formatStatement(output, *loop->initializer, indentation + 2);
    output << '\n' << std::string(indentation + 2, ' ');
    formatExpression(output, loop->condition);
    output << '\n';
    formatStatement(output, *loop->update, indentation + 2);
    output << '\n';
    formatStatement(output, *loop->body, indentation + 2);
    output << '\n' << std::string(indentation, ' ') << ')';
    return;
  }
  if (const auto *loop = std::get_if<WhileStatement>(&statement.node)) {
    output << "(while ";
    formatExpression(output, loop->condition);
    output << '\n';
    formatStatement(output, *loop->body, indentation + 2);
    output << '\n' << std::string(indentation, ' ') << ')';
  }
}

} // namespace

std::string formatAst(const Program &program) {
  std::ostringstream output;
  output << "(program\n";
  for (const auto &function : program.functions) {
    output << "  (fun " << function.name << " (";
    for (std::size_t index = 0; index < function.parameters.size(); ++index) {
      if (index != 0) {
        output << ' ';
      }
      output << function.parameters[index].name;
    }
    output << ")\n";
    for (const auto &statement : function.body) {
      formatStatement(output, statement, 4);
      output << '\n';
    }
    output << "  )\n";
  }
  output << ")\n";
  return output.str();
}

} // namespace mini
