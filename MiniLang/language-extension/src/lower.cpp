/*
 * Educational Mini compiler.
 * Demonstrates the translation pipeline for documented Mini 1.0 programs.
 * Diagnostics and edge-case handling are intentionally limited.
 * See the project specification and documented limitations.
 */

#include "lower.hpp"

#include <memory>
#include <utility>
#include <vector>

namespace mini {
namespace {

Statement lowerStatement(Statement statement);

void lowerStatements(std::vector<Statement> &statements) {
  for (auto &statement : statements) {
    statement = lowerStatement(std::move(statement));
  }
}

Statement lowerStatement(Statement statement) {
  if (auto *block = std::get_if<BlockStatement>(&statement.node)) {
    lowerStatements(block->statements);
    return statement;
  }

  if (auto *conditional = std::get_if<IfStatement>(&statement.node)) {
    *conditional->then_branch =
        lowerStatement(std::move(*conditional->then_branch));
    if (conditional->else_branch != nullptr) {
      *conditional->else_branch =
          lowerStatement(std::move(*conditional->else_branch));
    }
    return statement;
  }

  if (auto *loop = std::get_if<WhileStatement>(&statement.node)) {
    *loop->body = lowerStatement(std::move(*loop->body));
    return statement;
  }

  if (auto *loop = std::get_if<ForStatement>(&statement.node)) {
    const auto loop_span = statement.span;
    auto initializer = std::move(*loop->initializer);
    auto condition = std::move(loop->condition);
    auto update = std::move(*loop->update);
    auto body = lowerStatement(std::move(*loop->body));

    std::vector<Statement> while_body_statements;
    while_body_statements.push_back(std::move(body));
    while_body_statements.push_back(std::move(update));
    Statement while_body{
        loop_span, BlockStatement{std::move(while_body_statements)}};
    Statement while_statement{
        loop_span,
        WhileStatement{std::move(condition),
                       std::make_unique<Statement>(std::move(while_body))}};

    std::vector<Statement> outer_statements;
    outer_statements.push_back(std::move(initializer));
    outer_statements.push_back(std::move(while_statement));
    return Statement{loop_span,
                     BlockStatement{std::move(outer_statements)}};
  }

  return statement;
}

} // namespace

Program lower(Program program) {
  for (auto &function : program.functions) {
    lowerStatements(function.body);
  }
  return program;
}

} // namespace mini
