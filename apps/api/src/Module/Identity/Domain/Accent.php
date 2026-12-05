<?php

declare(strict_types=1);

namespace App\Module\Identity\Domain;

/** The closed palette of main colours: contrast is only guaranteed for these (SET-005). */
enum Accent: string
{
    case Platine = 'platine';
    case Azur = 'azur';
    case Indigo = 'indigo';
    case Violet = 'violet';
    case Orchidee = 'orchidee';
    case Cyan = 'cyan';
}
