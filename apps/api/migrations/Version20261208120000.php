<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261208120000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Dashboard summary cards: nine pinned cards instead of eight, to fill three columns.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql(<<<'SQL'
            ALTER TABLE identity_interface_preferences
                DROP CONSTRAINT identity_interface_preferences_dashboard_pins_valid,
                ADD CONSTRAINT identity_interface_preferences_dashboard_pins_valid
                    CHECK (jsonb_typeof(dashboard_pins) = 'array' AND jsonb_array_length(dashboard_pins) <= 9)
            SQL);
    }

    public function down(Schema $schema): void
    {
        // The former bound cannot hold a ninth card: it is unpinned, the others keep their order.
        $this->addSql('UPDATE identity_interface_preferences SET dashboard_pins = dashboard_pins - 8 WHERE jsonb_array_length(dashboard_pins) > 8');
        $this->addSql(<<<'SQL'
            ALTER TABLE identity_interface_preferences
                DROP CONSTRAINT identity_interface_preferences_dashboard_pins_valid,
                ADD CONSTRAINT identity_interface_preferences_dashboard_pins_valid
                    CHECK (jsonb_typeof(dashboard_pins) = 'array' AND jsonb_array_length(dashboard_pins) <= 8)
            SQL);
    }
}
