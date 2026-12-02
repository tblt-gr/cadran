<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20260928120000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return '[data] Adds the twelve-part monthly schedule of annual goal versions and splits existing ones linearly.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql(<<<'SQL'
            ALTER TABLE budget_goal_versions ADD CONSTRAINT budget_goal_versions_schedule_mode_valid
                CHECK (schedule_mode IS NULL OR (schedule_mode IN ('LINEAR', 'CUSTOM') AND target_amount IS NOT NULL))
            SQL);
        $this->addSql(<<<'SQL'
            CREATE TABLE budget_goal_schedule_parts (
                goal_version_id UUID NOT NULL,
                workspace_id UUID NOT NULL,
                month_index SMALLINT NOT NULL,
                amount NUMERIC(50, 24) NOT NULL,
                amount_scale SMALLINT NOT NULL,
                PRIMARY KEY (goal_version_id, month_index),
                CONSTRAINT budget_goal_schedule_parts_version_fk FOREIGN KEY (workspace_id, goal_version_id)
                    REFERENCES budget_goal_versions (workspace_id, id) ON DELETE CASCADE,
                CONSTRAINT budget_goal_schedule_parts_month_valid CHECK (month_index BETWEEN 1 AND 12),
                CONSTRAINT budget_goal_schedule_parts_amount_valid CHECK (amount >= 0),
                CONSTRAINT budget_goal_schedule_parts_scale_valid CHECK (amount_scale BETWEEN 0 AND 24)
            )
            SQL);
        $this->addSql(<<<'SQL'
            CREATE FUNCTION budget_goal_schedule_parts_immutable() RETURNS TRIGGER AS $$
            BEGIN
                RAISE EXCEPTION 'a goal schedule part is never edited in place';
            END;
            $$ LANGUAGE plpgsql
            SQL);
        $this->addSql(<<<'SQL'
            CREATE TRIGGER budget_goal_schedule_parts_no_update
                BEFORE UPDATE ON budget_goal_schedule_parts
                FOR EACH ROW EXECUTE FUNCTION budget_goal_schedule_parts_immutable()
            SQL);
        // The count is checked at commit, once the version and its parts have
        // all been written; the application checks that the parts sum exactly.
        $this->addSql(<<<'SQL'
            CREATE FUNCTION budget_goal_schedule_complete() RETURNS TRIGGER AS $$
            DECLARE
                target UUID;
                mode VARCHAR(8);
                part_count INTEGER;
            BEGIN
                IF TG_TABLE_NAME = 'budget_goal_versions' THEN
                    target := NEW.id;
                ELSE
                    target := coalesce(NEW.goal_version_id, OLD.goal_version_id);
                END IF;
                SELECT schedule_mode INTO mode FROM budget_goal_versions WHERE id = target;
                IF NOT FOUND THEN
                    RETURN NULL;
                END IF;
                SELECT count(*) INTO part_count FROM budget_goal_schedule_parts WHERE goal_version_id = target;
                IF (mode IS NULL AND part_count <> 0) OR (mode IS NOT NULL AND part_count <> 12) THEN
                    RAISE EXCEPTION 'a scheduled goal version has exactly twelve parts';
                END IF;
                RETURN NULL;
            END;
            $$ LANGUAGE plpgsql
            SQL);
        $this->addSql(<<<'SQL'
            CREATE CONSTRAINT TRIGGER budget_goal_versions_schedule_check
                AFTER INSERT OR UPDATE OF schedule_mode ON budget_goal_versions
                DEFERRABLE INITIALLY DEFERRED
                FOR EACH ROW EXECUTE FUNCTION budget_goal_schedule_complete()
            SQL);
        $this->addSql(<<<'SQL'
            CREATE CONSTRAINT TRIGGER budget_goal_schedule_parts_count_check
                AFTER INSERT OR DELETE ON budget_goal_schedule_parts
                DEFERRABLE INITIALLY DEFERRED
                FOR EACH ROW EXECUTE FUNCTION budget_goal_schedule_complete()
            SQL);

        // Frozen copy of the linear split: parts 1 to 11 are the target / 12
        // rounded half away from zero at the currency precision, December takes
        // the residual. A target finer than that precision, or too small, keeps
        // no schedule and reads as not calculable rather than as an invented one.
        $this->addSql(<<<'SQL'
            INSERT INTO budget_goal_schedule_parts (goal_version_id, workspace_id, month_index, amount, amount_scale)
            SELECT s.id, s.workspace_id, month_index,
                CASE WHEN month_index < 12 THEN s.part ELSE s.target_amount - 11 * s.part END,
                s.display_precision
            FROM (
                SELECT v.id, v.workspace_id, v.target_amount, a.display_precision,
                    round(v.target_amount / 12, a.display_precision) AS part
                FROM budget_goal_versions v
                JOIN budget_goals g ON g.workspace_id = v.workspace_id AND g.id = v.goal_id
                JOIN reference_assets a ON a.code = g.asset_code
                WHERE v.target_amount IS NOT NULL AND v.schedule_mode IS NULL
                    AND round(v.target_amount, a.display_precision) = v.target_amount
            ) s
            CROSS JOIN generate_series(1, 12) AS month_index
            WHERE s.target_amount - 11 * s.part >= 0
            SQL);
        $this->addSql(<<<'SQL'
            UPDATE budget_goal_versions v SET schedule_mode = 'LINEAR'
            WHERE v.schedule_mode IS NULL
                AND EXISTS (SELECT 1 FROM budget_goal_schedule_parts p WHERE p.goal_version_id = v.id)
            SQL);
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP TRIGGER budget_goal_versions_schedule_check ON budget_goal_versions');
        $this->addSql('DROP TABLE budget_goal_schedule_parts');
        $this->addSql('DROP FUNCTION budget_goal_schedule_complete()');
        $this->addSql('DROP FUNCTION budget_goal_schedule_parts_immutable()');
        $this->addSql('UPDATE budget_goal_versions SET schedule_mode = NULL');
        $this->addSql('ALTER TABLE budget_goal_versions DROP CONSTRAINT budget_goal_versions_schedule_mode_valid');
    }
}
