<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261204120000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Dashboard summary cards: the pinned indicators and goals of the workspace interface preferences.';
    }

    public function up(Schema $schema): void
    {
        // The default is the three cards the dashboard always showed, so no workspace changes visibly.
        $this->addSql(<<<'SQL'
            ALTER TABLE identity_interface_preferences
                ADD COLUMN dashboard_pins JSONB NOT NULL
                    DEFAULT '[{"kind":"KPI","key":"cashIncome"},{"kind":"KPI","key":"budgetExpenses"},{"kind":"KPI","key":"cashSavingsRate"}]'::jsonb,
                ADD CONSTRAINT identity_interface_preferences_dashboard_pins_valid
                    CHECK (jsonb_typeof(dashboard_pins) = 'array' AND jsonb_array_length(dashboard_pins) <= 8)
            SQL);
    }

    public function down(Schema $schema): void
    {
        $this->addSql(<<<'SQL'
            ALTER TABLE identity_interface_preferences
                DROP CONSTRAINT identity_interface_preferences_dashboard_pins_valid,
                DROP COLUMN dashboard_pins
            SQL);
    }
}
