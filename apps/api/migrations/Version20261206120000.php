<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261206120000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Whether the dashboard shows the emergency fund card.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE identity_interface_preferences ADD COLUMN show_emergency_fund BOOLEAN NOT NULL DEFAULT true');
    }

    public function down(Schema $schema): void
    {
        // Display only: rolling back shows the card again, never changes a figure.
        $this->addSql('ALTER TABLE identity_interface_preferences DROP COLUMN show_emergency_fund');
    }
}
