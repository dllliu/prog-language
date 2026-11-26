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
  if (std::holds_alternative<BlockStatement>(statement.node)){
    auto &block = std::get<BlockStatement>(statement.node);
    lowerStatements(block.statements);
    return statement; // return updated original statement
  }

  if (std::holds_alternative<IfStatement>(statement.node)){
    auto &if_stmt = std::get<IfStatement>(statement.node);
    *if_stmt.then_branch = lowerStatement(std::move(*if_stmt.then_branch));
    if (if_stmt.else_branch){
      *if_stmt.else_branch = lowerStatement(std::move(*if_stmt.else_branch));    
    }
    return statement;
  }

  if (std::holds_alternative<ForStatement>(statement.node)){
    const auto span = statement.span;
    auto &for_stmt = std::get<ForStatement>(statement.node);

    Statement initializer = std::move(*for_stmt.initializer);
    Statement update = std::move(*for_stmt.update);
    Expression condition = std::move(for_stmt.condition);

    Statement lowered_body = lowerStatement(std::move(*for_stmt.body)); // move original body recursively
    
    std::vector<Statement> while_body_stmts;
    while_body_stmts.push_back(std::move(lowered_body));
    while_body_stmts.push_back(std::move(update));
    
    Statement synth_while{
      span,
      BlockStatement{std::move(while_body_stmts)}
    };

    WhileStatement while_node{
      std::move(condition), 
      std::make_unique<Statement>(std::move(synth_while))
    };

    Statement while_stmt = Statement{
      span,
      std::move(while_node)
    };

    std::vector<Statement> outer_stmts;
    outer_stmts.push_back(std::move(initializer));
    outer_stmts.push_back(std::move(while_stmt));
    return Statement{
      span,
      BlockStatement{std::move(outer_stmts)}
    };
  }

  // 3. For a ForStatement, save statement.span. Move the initializer and update
  //  statements out of their pointers and move the condition expression.
  //  Move the original body through lowerStatement to transform nested loops.
  // 4. Create a vector for the synthetic while body. Append the lowered original
  //   body as one complete BlockStatement, then the update, using std::move.
  //   Never splice out the original body's children.
  // 5. Wrap that vector in a BlockStatement using the loop span. Construct a
  //   WhileStatement from the moved condition and an owned pointer to this
  //   synthetic body; wrap it in a Statement with the same span.
  // 6. Create an outer vector containing the initializer then the while statement.
  //   Return it as a BlockStatement wrapped in a Statement with the saved span.

  return statement;
}

} // namespace

Program lower(Program program) {
  lowerStatements(program.main_body);
  return program;
}

} // namespace mini
