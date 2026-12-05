<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261205120000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Display choices that changed what a screen shows and lived in the browser: hidden amounts, empty transfer accounts, performance columns and year-over-year changes.';
    }

    public function up(Schema $schema): void
    {
        // Each default is what a browser without a local choice showed, so no workspace changes visibly.
        $this->addSql(<<<'SQL'
            ALTER TABLE identity_interface_preferences
                ADD COLUMN amounts_hidden BOOLEAN NOT NULL DEFAULT false,
                ADD COLUMN show_empty_transfer_accounts BOOLEAN NOT NULL DEFAULT false,
                ADD COLUMN performance_columns JSONB NOT NULL DEFAULT '{}'::jsonb,
                ADD CONSTRAINT identity_interface_preferences_performance_columns_valid
                    CHECK (jsonb_typeof(performance_columns) = 'object')
            SQL);
        $this->addSql('ALTER TABLE reporting_annual_report_preferences ADD COLUMN show_changes BOOLEAN NOT NULL DEFAULT false');
    }

    public function down(Schema $schema): void
    {
        // The four choices are display only: rolling back loses them, never a figure.
        $this->addSql(<<<'SQL'
            ALTER TABLE identity_interface_preferences
                DROP CONSTRAINT identity_interface_preferences_performance_columns_valid,
                DROP COLUMN amounts_hidden,
                DROP COLUMN show_empty_transfer_accounts,
                DROP COLUMN performance_columns
            SQL);
        $this->addSql('ALTER TABLE reporting_annual_report_preferences DROP COLUMN show_changes');
    }
}
