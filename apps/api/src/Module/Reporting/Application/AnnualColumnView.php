<?php

declare(strict_types=1);

namespace App\Module\Reporting\Application;

final readonly class AnnualColumnView
{
    public function __construct(
        public string $id,
        public string $label,
        public string $kind,
        public ?string $assetCode,
        public bool $known,
        public string $formula,
        public string $scope,
        public ?string $institution = null,
        public ?string $parentLabel = null,
    ) {
    }

    public static function of(AnnualColumn $column, ?string $assetCode): self
    {
        $definition = AnnualColumnDefinition::of($column->id);

        return new self(
            $column->id,
            $column->label,
            $column->kind->value,
            $assetCode,
            $column->known,
            $definition->formula,
            $definition->scope,
            $column->institution,
            $column->parentLabel,
        );
    }
}
