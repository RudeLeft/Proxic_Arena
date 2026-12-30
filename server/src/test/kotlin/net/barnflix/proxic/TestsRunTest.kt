package net.barnflix.proxic

import java.io.File
import java.lang.reflect.Method
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * JUnit passes over a `@Test` that returns a value without a word: it neither
 * fails nor shows as skipped. `fun ...() = helper { }` returns whatever the
 * helper does, so it is easily written by mistake.
 */
class TestsRunTest {
    @Test
    fun `no test returns a value, or it would never run`() {
        val folder =
            File(
                TestsRunTest::class.java.protectionDomain.codeSource.location
                    .toURI(),
            )
        val tests =
            folder
                .walkTopDown()
                .filter { it.extension == "class" }
                .map {
                    it
                        .relativeTo(folder)
                        .invariantSeparatorsPath
                        .removeSuffix(".class")
                        .replace('/', '.')
                }.flatMap { Class.forName(it, false, TestsRunTest::class.java.classLoader).declaredMethods.toList() }
                .filter { it.isAnnotationPresent(Test::class.java) }
                .toList()
        assertTrue(tests.any { it.declaringClass == TestsRunTest::class.java }, "the tests were not found in $folder")
        assertEquals(emptyList(), tests.filter { it.returnType != Void.TYPE }.map(::named))
    }

    private fun named(test: Method) = "${test.declaringClass.simpleName}: ${test.name}"
}
