import { useCallback, useEffect, useMemo, useState } from 'react';
import { createLessonPlan } from '../utils/instructorOrchestrator';

export function useInstructorLesson(circuit, result) {
  const [instructorMode, setInstructorMode] = useState(null);
  const [instructorPhase, setInstructorPhase] = useState('intro');
  const [instructorStepIndex, setInstructorStepIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);

  const lesson = useMemo(() => createLessonPlan(circuit, result), [circuit, result]);

  useEffect(() => {
    setInstructorMode(null);
    setInstructorPhase('intro');
    setInstructorStepIndex(0);
    setIsPaused(false);
  }, [circuit?.id]);

  const resetLessonProgress = useCallback(() => {
    setInstructorPhase('intro');
    setInstructorStepIndex(0);
    setIsPaused(false);
  }, []);

  const startInstructor = useCallback((mode) => {
    setInstructorMode(mode);
    setInstructorPhase('intro');
    setInstructorStepIndex(0);
    setIsPaused(false);
  }, []);

  const stopInstructor = useCallback(() => {
    setInstructorMode(null);
    setInstructorPhase('intro');
    setInstructorStepIndex(0);
    setIsPaused(false);
  }, []);

  const advanceInstructor = useCallback(() => {
    if (!lesson) return;
    if (instructorPhase === 'intro') {
      setInstructorPhase('step');
      setInstructorStepIndex(0);
    } else if (instructorPhase === 'step') {
      if (instructorStepIndex + 1 < lesson.steps.length) {
        setInstructorStepIndex((i) => i + 1);
      } else {
        setInstructorPhase('summary');
      }
    }
  }, [lesson, instructorPhase, instructorStepIndex]);

  const prevInstructor = useCallback(() => {
    if (instructorPhase === 'summary' && lesson) {
      setInstructorPhase('step');
      setInstructorStepIndex(Math.max(0, lesson.steps.length - 1));
    } else if (instructorPhase === 'step') {
      if (instructorStepIndex > 0) {
        setInstructorStepIndex((i) => i - 1);
      } else {
        setInstructorPhase('intro');
      }
    }
  }, [lesson, instructorPhase, instructorStepIndex]);

  useEffect(() => {
    if (
      instructorMode !== 'guided' ||
      isPaused ||
      instructorPhase === 'summary' ||
      !lesson ||
      voiceEnabled
    ) {
      return undefined;
    }
    const timer = setTimeout(() => {
      advanceInstructor();
    }, 2600);
    return () => clearTimeout(timer);
  }, [instructorMode, isPaused, instructorPhase, instructorStepIndex, lesson, voiceEnabled, advanceInstructor]);

  const activeOperation =
    instructorMode && instructorPhase === 'step' && lesson?.steps[instructorStepIndex]
      ? lesson.steps[instructorStepIndex].operation
      : null;

  return {
    lesson,
    instructorMode,
    instructorPhase,
    instructorStepIndex,
    isPaused,
    voiceEnabled,
    activeOperation,
    setIsPaused,
    setVoiceEnabled,
    resetLessonProgress,
    startInstructor,
    stopInstructor,
    advanceInstructor,
    prevInstructor,
  };
}
