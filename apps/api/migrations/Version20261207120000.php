<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261207120000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Theme and main colour of the interface.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql("ALTER TABLE identity_interface_preferences ADD COLUMN theme VARCHAR(6) NOT NULL DEFAULT 'dark' CONSTRAINT identity_interface_preferences_theme_check CHECK (theme IN ('dark', 'light', 'system'))");
        $this->addSql("ALTER TABLE identity_interface_preferences ADD COLUMN accent VARCHAR(10) NOT NULL DEFAULT 'platine' CONSTRAINT identity_interface_preferences_accent_check CHECK (accent IN ('platine', 'azur', 'indigo', 'violet', 'orchidee', 'cyan'))");
    }

    public function down(Schema $schema): void
    {
        // Display only: rolling back returns to the dark platinum look.
        $this->addSql('ALTER TABLE identity_interface_preferences DROP COLUMN theme');
        $this->addSql('ALTER TABLE identity_interface_preferences DROP COLUMN accent');
    }
}
