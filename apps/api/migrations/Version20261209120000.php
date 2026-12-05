<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261209120000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Interface language of the workspace: French (default) or English.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql(<<<'SQL'
            ALTER TABLE identity_interface_preferences
                ADD COLUMN language VARCHAR(2) NOT NULL DEFAULT 'fr'
                    CONSTRAINT identity_interface_preferences_language_valid CHECK (language IN ('fr', 'en'))
            SQL);
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE identity_interface_preferences DROP COLUMN language');
    }
}
