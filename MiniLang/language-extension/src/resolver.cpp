/*
 * Educational Mini compiler.
 * Demonstrates the translation pipeline for documented Mini 1.0 programs.
 * Diagnostics and edge-case handling are intentionally limited.
 * See the project specification and documented limitations.
 */

#include "resolver.hpp"

#include "diagnostics.hpp"

#include <cstddef>
#include <optional>
#include <string>
#include <unordered_map>
#include <vector>

namespace mini {
namespace {

struct Binding {
  SymbolId id;
  bool defined;
};

struct FunctionSignature {
  FunctionId id;
  std::size_t arity;
};

class Resolver {
public:
  Resolver(const SourceText &source, Program &program)
      : source_(source), program_(program) {}

  Resolution run() {
    collectFunctions();
    if (!main_function_) {
      throw CompileError(
          Phase::Resolve, source_.name(), source_.span(source_.size()),
          "program must declare exactly one function named 'main'");
    }

    for (auto &function : program_.functions) {
      beginScope();
      for (auto &parameter : function.parameters) {
        const auto id = next_symbol_;
        if (!scopes_.back().emplace(parameter.name, Binding{id, true}).second) {
          throw CompileError(Phase::Resolve, source_.name(), parameter.name_span,
                             "duplicate parameter '" + parameter.name + "'");
        }
        parameter.resolved_id = id;
        ++next_symbol_;
      }
      resolveStatements(function.body);
      endScope();
    }

    return Resolution{*main_function_};
  }

private:
  using Scope = std::unordered_map<std::string, Binding>;

  void collectFunctions() {
    for (FunctionId id = 0; id < program_.functions.size(); ++id) {
      auto &function = program_.functions[id];
      const auto insertion = functions_.emplace(
          function.name, FunctionSignature{id, function.parameters.size()});
      if (!insertion.second) {
        throw CompileError(Phase::Resolve, source_.name(), function.name_span,
                           "duplicate function '" + function.name + "'");
      }

      function.resolved_id = id;
      if (function.name == "main") {
        if (!function.parameters.empty()) {
          throw CompileError(Phase::Resolve, source_.name(), function.name_span,
                             "function 'main' must have no parameters");
        }
        main_function_ = id;
      }
    }
  }

  void beginScope() { scopes_.emplace_back(); }

  void endScope() { scopes_.pop_back(); }

  void resolveStatements(std::vector<Statement> &statements) {
    for (auto &statement : statements) {
      resolveStatement(statement);
    }
  }

  void resolveStatement(Statement &statement) {
    if (auto *result = std::get_if<ReturnStatement>(&statement.node)) {
      resolveExpression(result->expression);
      return;
    }

    if (auto *print = std::get_if<PrintStatement>(&statement.node)) {
      resolveExpression(print->expression);
      return;
    }

    if (auto *variable = std::get_if<VarStatement>(&statement.node)) {
      declare(*variable);
      resolveExpression(variable->initializer);
      define(variable->name);
      return;
    }

    if (auto *assignment =
            std::get_if<AssignmentStatement>(&statement.node)) {
      assignment->resolved_id =
          resolveName(assignment->name, assignment->name_span);
      resolveExpression(assignment->value);
      return;
    }

    if (auto *expression =
            std::get_if<ExpressionStatement>(&statement.node)) {
      resolveExpression(expression->expression);
      return;
    }

    if (auto *conditional = std::get_if<IfStatement>(&statement.node)) {
      resolveExpression(conditional->condition);
      resolveStatement(*conditional->then_branch);
      if (conditional->else_branch != nullptr) {
        resolveStatement(*conditional->else_branch);
      }
      return;
    }

    if (std::holds_alternative<ForStatement>(statement.node)) {
      throw CompileError(Phase::Resolve, source_.name(), statement.span,
                         "for statement reached resolution before lowering");
    }

    if (auto *loop = std::get_if<WhileStatement>(&statement.node)) {
      resolveExpression(loop->condition);
      resolveStatement(*loop->body);
      return;
    }

    if (auto *block = std::get_if<BlockStatement>(&statement.node)) {
      beginScope();
      resolveStatements(block->statements);
      endScope();
      return;
    }

    throw CompileError(Phase::Resolve, source_.name(), statement.span,
                       "unsupported statement node");
  }

  void declare(VarStatement &variable) {
    auto &scope = scopes_.back();
    const auto id = next_symbol_;
    if (!scope.emplace(variable.name, Binding{id, false}).second) {
      throw CompileError(Phase::Resolve, source_.name(), variable.name_span,
                         "duplicate variable '" + variable.name +
                             "' in the same scope");
    }

    variable.resolved_id = id;
    ++next_symbol_;
  }

  void define(const std::string &name) { scopes_.back().at(name).defined = true; }

  SymbolId resolveName(const std::string &name, const SourceSpan span) const {
    for (auto scope = scopes_.rbegin(); scope != scopes_.rend(); ++scope) {
      const auto binding = scope->find(name);
      if (binding == scope->end()) {
        continue;
      }
      if (!binding->second.defined) {
        throw CompileError(Phase::Resolve, source_.name(), span,
                           "cannot read variable '" + name +
                               "' in its own initializer");
      }
      return binding->second.id;
    }

    throw CompileError(Phase::Resolve, source_.name(), span,
                       "unknown variable '" + name + "'");
  }

  void resolveExpression(Expression &expression) {
    if (auto *call = std::get_if<CallExpression>(&expression.node)) {
      const auto function = functions_.find(call->name);
      if (function == functions_.end()) {
        throw CompileError(Phase::Resolve, source_.name(), call->name_span,
                           "unknown function '" + call->name + "'");
      }
      const auto &signature = function->second;
      if (call->arguments.size() != signature.arity) {
        throw CompileError(
            Phase::Resolve, source_.name(), call->name_span,
            "function '" + call->name + "' expects " +
                std::to_string(signature.arity) + " arguments but got " +
                std::to_string(call->arguments.size()));
      }
      call->resolved_id = signature.id;
      for (auto &argument : call->arguments) {
        resolveExpression(argument);
      }
      return;
    }

    if (auto *variable =
            std::get_if<VariableExpression>(&expression.node)) {
      variable->resolved_id = resolveName(variable->name, expression.span);
      return;
    }

    if (auto *grouping =
            std::get_if<GroupingExpression>(&expression.node)) {
      resolveExpression(*grouping->expression);
      return;
    }

    if (auto *unary = std::get_if<UnaryExpression>(&expression.node)) {
      resolveExpression(*unary->operand);
      return;
    }

    if (auto *binary = std::get_if<BinaryExpression>(&expression.node)) {
      resolveExpression(*binary->left);
      resolveExpression(*binary->right);
    }
  }

  const SourceText &source_;
  Program &program_;
  std::unordered_map<std::string, FunctionSignature> functions_;
  std::optional<FunctionId> main_function_;
  std::vector<Scope> scopes_;
  SymbolId next_symbol_{0};
};

} // namespace

Resolution resolve(const SourceText &source, Program &program) {
  return Resolver(source, program).run();
}

} // namespace mini
