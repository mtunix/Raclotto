"""The rule behind each achievement; a key is either in `EVALUATORS` or in `UNFINISHED`."""

from back.src.entity.achievement import AchievementKey
from back.src.interactor.achievement_evaluator import AchievementEvaluator
from back.src.interactor.achievement_evaluators.bingo_evaluator import BingoEvaluator
from back.src.interactor.achievement_evaluators.biotonne_evaluator import BiotonneEvaluator
from back.src.interactor.achievement_evaluators.cheese_not_found_evaluator import CheeseNotFoundEvaluator
from back.src.interactor.achievement_evaluators.cheesus_christ_evaluator import CheesusChristEvaluator
from back.src.interactor.achievement_evaluators.connoisseur_evaluator import ConnoisseurEvaluator
from back.src.interactor.achievement_evaluators.copy_paste_evaluator import CopyPasteEvaluator
from back.src.interactor.achievement_evaluators.double_kill_evaluator import DoubleKillEvaluator
from back.src.interactor.achievement_evaluators.duel_evaluator import DuelEvaluator
from back.src.interactor.achievement_evaluators.easter_egg_evaluator import EasterEggEvaluator
from back.src.interactor.achievement_evaluators.firewall_evaluator import FirewallEvaluator
from back.src.interactor.achievement_evaluators.first_blood_evaluator import FirstBloodEvaluator
from back.src.interactor.achievement_evaluators.garbage_collector_evaluator import GarbageCollectorEvaluator
from back.src.interactor.achievement_evaluators.gotta_eat_em_all_evaluator import GottaEatEmAllEvaluator
from back.src.interactor.achievement_evaluators.happy_new_year_evaluator import HappyNewYearEvaluator
from back.src.interactor.achievement_evaluators.japan_evaluator import JapanEvaluator
from back.src.interactor.achievement_evaluators.king_of_the_grill_evaluator import KingOfTheGrillEvaluator
from back.src.interactor.achievement_evaluators.king_of_the_sauce_evaluator import KingOfTheSauceEvaluator
from back.src.interactor.achievement_evaluators.last_pan_standing_evaluator import LastPanStandingEvaluator
from back.src.interactor.achievement_evaluators.local_guide_evaluator import LocalGuideEvaluator
from back.src.interactor.achievement_evaluators.local_host_evaluator import LocalHostEvaluator
from back.src.interactor.achievement_evaluators.marzi_pan_evaluator import MarziPanEvaluator
from back.src.interactor.achievement_evaluators.pan_o_rama_evaluator import PanORamaEvaluator
from back.src.interactor.achievement_evaluators.pan_sexual_evaluator import PanSexualEvaluator
from back.src.interactor.achievement_evaluators.panda_evaluator import PandaEvaluator
from back.src.interactor.achievement_evaluators.pandler_evaluator import PandlerEvaluator
from back.src.interactor.achievement_evaluators.panini_evaluator import PaniniEvaluator
from back.src.interactor.achievement_evaluators.pantastic_evaluator import PantasticEvaluator
from back.src.interactor.achievement_evaluators.raclotto_normalverbraucher_evaluator import (
    RaclottoNormalverbraucherEvaluator,
)
from back.src.interactor.achievement_evaluators.second_to_none_evaluator import SecondToNoneEvaluator
from back.src.interactor.achievement_evaluators.stack_overflow_evaluator import StackOverflowEvaluator
from back.src.interactor.achievement_evaluators.steakholder_evaluator import SteakholderEvaluator
from back.src.interactor.achievement_evaluators.survival_of_the_fittest_evaluator import SurvivalOfTheFittestEvaluator
from back.src.interactor.achievement_evaluators.vanilla_evaluator import VanillaEvaluator
from back.src.interactor.achievement_evaluators.verpant_evaluator import VerpantEvaluator

EVALUATORS: dict[str, AchievementEvaluator] = {
    AchievementKey.stack_overflow: StackOverflowEvaluator(),
    AchievementKey.first_blood: FirstBloodEvaluator(),
    AchievementKey.local_guide: LocalGuideEvaluator(),
    AchievementKey.local_host: LocalHostEvaluator(),
    AchievementKey.king_of_the_sauce: KingOfTheSauceEvaluator(),
    AchievementKey.king_of_the_grill: KingOfTheGrillEvaluator(),
    AchievementKey.garbage_collector: GarbageCollectorEvaluator(),
    AchievementKey.double_kill: DoubleKillEvaluator(),
    AchievementKey.connoisseur: ConnoisseurEvaluator(),
    AchievementKey.last_pan_standing: LastPanStandingEvaluator(),
    AchievementKey.vanilla: VanillaEvaluator(),
    AchievementKey.pandler: PandlerEvaluator(),
    AchievementKey.survival_of_the_fittest: SurvivalOfTheFittestEvaluator(),
    AchievementKey.pantastic: PantasticEvaluator(),
    AchievementKey.steakholder: SteakholderEvaluator(),
    AchievementKey.biotonne: BiotonneEvaluator(),
    AchievementKey.gotta_eat_em_all: GottaEatEmAllEvaluator(),
    AchievementKey.japan: JapanEvaluator(),
    AchievementKey.happy_new_year: HappyNewYearEvaluator(),
    AchievementKey.second_to_none: SecondToNoneEvaluator(),
    AchievementKey.verpant: VerpantEvaluator(),
    AchievementKey.duel: DuelEvaluator(),
    AchievementKey.pan_sexual: PanSexualEvaluator(),
    AchievementKey.marzi_pan: MarziPanEvaluator(),
    AchievementKey.copy_paste: CopyPasteEvaluator(),
    AchievementKey.panda: PandaEvaluator(),
    AchievementKey.panini: PaniniEvaluator(),
    AchievementKey.pan_o_rama: PanORamaEvaluator(),
    AchievementKey.firewall: FirewallEvaluator(),
    AchievementKey.easter_egg: EasterEggEvaluator(),
    AchievementKey.cheese_not_found: CheeseNotFoundEvaluator(),
    AchievementKey.cheesus_christ: CheesusChristEvaluator(),
    AchievementKey.raclotto_normalverbraucher: RaclottoNormalverbraucherEvaluator(),
    AchievementKey.bingo: BingoEvaluator(),
}

# Without a rule yet, so only a holder sees them (`Achievements.statuses`).
UNFINISHED = frozenset(
    {
        AchievementKey.wizard,
        AchievementKey.pan_nic,
    }
)
