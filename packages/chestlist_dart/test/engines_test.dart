import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:test/test.dart';

void main() {
  group('Weekly budget pacing engine', () {
    test('formats centavos in Philippine pesos cleanly', () {
      expect(formatPhpCentavos(235000), '₱2,350');
      expect(formatPhpCentavos(12550), '₱125.50');
      expect(formatPhpCentavos(-50000), '-₱500');
    });

    test('computes safe daily spend and category alerts at 80%+', () {
      final report = evaluateWeeklyBudgetPacing(
        allowanceCentavos: 500000,
        spentCentavos: 265000,
        daysLeft: 5,
        categoryCaps: const <CategoryCapInput>[
          CategoryCapInput(name: 'Food', limitCentavos: 120000, spentCentavos: 120000),
          CategoryCapInput(name: 'Beauty', limitCentavos: 50000, spentCentavos: 45000),
          CategoryCapInput(name: 'Culture', limitCentavos: 30000, spentCentavos: 2000),
        ],
      );

      expect(report.remainingCentavos, 235000);
      expect(report.safeDailyCentavos, 47000);
      expect(report.alerts.length, 2);
      expect(report.alerts.first.name, 'Food');
      expect(report.alerts.first.severity, 'reached');
      expect(report.alerts.last.name, 'Beauty');
      expect(report.alerts.last.severity, 'warning');
    });
  });

  group('Alkansya & Debt payoff engine', () {
    test('projects weeks to Alkansya goal and milestone badge', () {
      final projection = projectAlkansyaGoal(
        targetCentavos: 1000000,
        savedCentavos: 550000,
        weeklyDepositCentavos: 50000,
      );
      expect(projection.percentComplete, 55);
      expect(projection.weeksToGoal, 9);
      expect(projection.milestoneBadge, 'Halfway there');
    });

    test('avalanche saves interest compared to snowball on high-APR balance', () {
      final comparison = compareDebtPayoffStrategies(
        monthlyBudgetCentavos: 300000,
        debts: const <DebtAccountInput>[
          DebtAccountInput(
            id: 'd1',
            name: 'Small Zero-APR Loan',
            balanceCentavos: 400000,
            aprPercent: 0,
            minPaymentCentavos: 50000,
          ),
          DebtAccountInput(
            id: 'd2',
            name: 'High-APR PayLater',
            balanceCentavos: 900000,
            aprPercent: 36,
            minPaymentCentavos: 100000,
          ),
        ],
      );
      expect(comparison.recommendedStrategy, 'avalanche');
      expect(comparison.interestSavedCentavos, greaterThan(0));
      expect(comparison.avalanche.monthsToDebtFree, greaterThan(0));
    });
  });

  group('Filipino expense categorizer engine', () {
    test('recognizes local food, commute, and pharmacy phrases', () {
      expect(classifyExpenseFilipino('Okinawa milk tea 50%').category, 'Food');
      expect(classifyExpenseFilipino('Angkas ride to campus').category, 'Transport');
      expect(classifyExpenseFilipino('Watsons sunscreen restock').category, 'Beauty');
      expect(classifyExpenseFilipino('Meralco share').category, 'Bills');
    });
  });

  group('Wellness & cycle rhythm engine', () {
    test('estimates phase, discrete label, and lowers blocks on low sleep', () {
      final rhythm = evaluateEnergyCycleRhythm(
        daysSinceLastPeriodStart: 8,
        energyLevel: 4,
        sleepHours: 5.5,
      );
      expect(rhythm.cycleDay, 9);
      expect(rhythm.phase, 'Follicular');
      expect(rhythm.discreteLabel, 'Rising rhythm');
      expect(rhythm.suggestedFocusBlocks, 3);
      expect(rhythm.hydrationTargetCups, 9);
    });

    test('computes consecutive habit streak up to today or yesterday', () {
      final streak = computeHabitStreak(
        completedDatesIso: const <String>['2026-12-25', '2026-12-26', '2026-12-27'],
        todayIso: '2026-12-28',
      );
      expect(streak, 3);
    });
  });
}
