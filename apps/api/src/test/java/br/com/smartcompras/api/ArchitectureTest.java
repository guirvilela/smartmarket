package br.com.smartcompras.api;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.lang.ArchRule;
import com.tngtech.archunit.library.GeneralCodingRules;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import org.springframework.web.bind.annotation.RestController;

import static com.tngtech.archunit.base.DescribedPredicate.not;
import static com.tngtech.archunit.core.domain.JavaClass.Predicates.resideInAPackage;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.library.dependencies.SlicesRuleDefinition.slices;

/**
 * Structural rules for the modular monolith: {@code br.com.smartcompras.api.<module>} packages must not
 * form cycles, {@code shared} must stay independent of business modules, and a few coding rules that keep
 * logs and injection predictable.
 */
class ArchitectureTest {

	static final String BASE_PACKAGE = "br.com.smartcompras.api";

	private static JavaClasses productionClasses;

	@BeforeAll
	static void importClasses() {
		productionClasses = new ClassFileImporter().withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
			.importPackages(BASE_PACKAGE);
	}

	@Test
	void modulesAreFreeOfCycles() {
		ArchRule rule = slices().matching(BASE_PACKAGE + ".(*)..").should().beFreeOfCycles();
		rule.check(productionClasses);
	}

	@Test
	void sharedDoesNotDependOnBusinessModules() {
		ArchRule rule = noClasses().that()
			.resideInAPackage(BASE_PACKAGE + ".shared..")
			.should()
			.dependOnClassesThat(resideInAPackage(BASE_PACKAGE + "..").and(not(resideInAPackage(BASE_PACKAGE + ".shared.."))))
			.because("shared is the foundation every module builds on; it must not know about any of them");
		rule.check(productionClasses);
	}

	@Test
	void restControllersLiveInWebPackagesAndAreNamedConsistently() {
		ArchRule rule = classes().that()
			.areAnnotatedWith(RestController.class)
			.should()
			.resideInAPackage("..web..")
			.andShould()
			.haveSimpleNameEndingWith("Controller");
		rule.check(productionClasses);
	}

	@Test
	void noFieldInjection() {
		GeneralCodingRules.NO_CLASSES_SHOULD_USE_FIELD_INJECTION.check(productionClasses);
	}

	@Test
	void loggingGoesThroughSlf4jOnly() {
		GeneralCodingRules.NO_CLASSES_SHOULD_ACCESS_STANDARD_STREAMS.check(productionClasses);
		GeneralCodingRules.NO_CLASSES_SHOULD_USE_JAVA_UTIL_LOGGING.check(productionClasses);
	}

	@Test
	void legacyJavaxNamespacesAreNotUsed() {
		ArchRule rule = noClasses().should()
			.dependOnClassesThat()
			.resideInAnyPackage("javax.persistence..", "javax.validation..", "javax.servlet..", "javax.annotation..")
			.because("Jakarta EE 11 namespaces (jakarta.*) are the only supported ones");
		rule.check(productionClasses);
	}

}
