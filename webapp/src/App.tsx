import React, { useEffect, useMemo, useState } from "react";
import { Dumbbell, Plus, Trash2, Download, Upload, BarChart3, Calendar, Scale, Save, Edit3, DatabaseZap } from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
  Legend,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const LS_KEY = "gym-notebook-v1";
const COMMON_EXERCISES = [
  "Barbell Back Squat",
  "Barbell Bench Press",
  "Deadlift",
  "Overhead Press",
  "Pull-up",
  "Bent-Over Row",
  "Dumbbell Bench Press",
  "Lat Pulldown",
  "Seated Row",
  "Leg Press",
  "Leg Curl",
  "Leg Extension",
  "Cable Fly",
  "Bicep Curl",
  "Tricep Pushdown",
] as const;

type Unit = "kg" | "lb";

interface SetEntry {
  id: string;
  weightKg: number;
  reps: number;
  rpe?: number;
  notes?: string;
}

interface Exercise {
  id: string;
  name: string;
  sets: SetEntry[];
}

interface Workout {
  id: string;
  date: string;
  title: string;
  notes: string;
  exercises: Exercise[];
}

interface BodyweightEntry {
  id: string;
  date: string;
  weightKg: number;
}

interface State {
  unit: Unit;
  workouts: Workout[];
  bodyweight: BodyweightEntry[];
}

const defaultState: State = {
  unit: "kg",
  workouts: [],
  bodyweight: [],
};

const kgToLb = (kg: number | null | undefined) =>
  kg == null ? 0 : Math.round(kg * 2.2046226218 * 100) / 100;
const lbToKg = (lb: number | null | undefined) =>
  lb == null ? 0 : Math.round(((lb ?? 0) / 2.2046226218) * 100) / 100;
const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
const todayISO = () => new Date().toISOString().slice(0, 10);
const fmtDate = (d: string) => new Date(d).toLocaleDateString();
const startOfWeek = (d: string) => {
  const date = new Date(d);
  const day = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - day);
  date.setHours(0, 0, 0, 0);
  return date.toISOString().slice(0, 10);
};
const estimate1RM = (weight: number, reps: number) =>
  Math.round(weight * (1 + reps / 30) * 10) / 10;

export default function GymNotebookApp() {
  const [state, setState] = useState<State>(() => {
    try {
      const saved = localStorage.getItem(LS_KEY);
      return saved ? (JSON.parse(saved) as State) : defaultState;
    } catch {
      return defaultState;
    }
  });
  const [activeTab, setActiveTab] = useState("workout");
  const [editingWorkoutId, setEditingWorkoutId] = useState<string | null>(null);

  useEffect(() => {
    localStorage.setItem(LS_KEY, JSON.stringify(state));
  }, [state]);

  const unit = state.unit;
  const toDisplay = (kg: number) => (unit === "kg" ? kg : kgToLb(kg));
  const fromDisplay = (val: number) => (unit === "kg" ? Number(val) : lbToKg(Number(val)));

  const workoutsSorted = useMemo(
    () => [...state.workouts].sort((a, b) => (a.date < b.date ? 1 : -1)),
    [state.workouts]
  );

  const totals = useMemo(() => summarizeTotals(state.workouts), [state.workouts]);
  const prMap = useMemo(() => computePRs(state.workouts), [state.workouts]);
  const weeklyVolume = useMemo(() => computeWeeklyVolume(state.workouts), [state.workouts]);
  const bodyweightSeries = useMemo(
    () => withMovingAverage(state.bodyweight),
    [state.bodyweight]
  );

  const addWorkout = () => {
    const newW: Workout = {
      id: uid(),
      date: todayISO(),
      title: "Full Body",
      notes: "",
      exercises: [],
    };
    setState((s) => ({ ...s, workouts: [newW, ...s.workouts] }));
    setEditingWorkoutId(newW.id);
    setActiveTab("workout");
  };

  const upsertWorkout = (workout: Workout) => {
    setState((s) => ({
      ...s,
      workouts: s.workouts.some((w) => w.id === workout.id)
        ? s.workouts.map((w) => (w.id === workout.id ? workout : w))
        : [workout, ...s.workouts],
    }));
  };

  const deleteWorkout = (id: string) => {
    setState((s) => ({ ...s, workouts: s.workouts.filter((w) => w.id !== id) }));
    if (editingWorkoutId === id) setEditingWorkoutId(null);
  };

  const addBodyweight = (date: string, weightDisplay: number) => {
    const entry: BodyweightEntry = {
      id: uid(),
      date,
      weightKg: fromDisplay(weightDisplay),
    };
    setState((s) => ({
      ...s,
      bodyweight: [...s.bodyweight.filter((b) => b.date !== date), entry].sort((a, b) =>
        a.date.localeCompare(b.date)
      ),
    }));
  };

  const deleteBodyweight = (id: string) => {
    setState((s) => ({ ...s, bodyweight: s.bodyweight.filter((b) => b.id !== id) }));
  };

  const resetAll = () => {
    if (!window.confirm("This will delete all data on this device. Continue?")) return;
    setState(defaultState);
    setEditingWorkoutId(null);
  };

  const exportJSON = () =>
    downloadFile(
      `gym-notebook-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(state, null, 2)
    );
  const exportCSV = () => downloadFile(`gym-notebook-workouts.csv`, workoutsToCSV(state.workouts));

  const importJSON = async (file: File | undefined | null) => {
    if (!file) return;
    const text = await file.text();
    try {
      const incoming = JSON.parse(text) as Partial<State>;
      if (!incoming || typeof incoming !== "object") throw new Error("Invalid file");
      setState((s) => ({ ...s, ...incoming }));
    } catch (e) {
      window.alert("Import failed: " + (e instanceof Error ? e.message : "Unknown error"));
    }
  };

  const seedDemo = () => {
    const demo = makeDemoData();
    setState(demo);
    setEditingWorkoutId(demo.workouts[0]?.id ?? null);
  };

  const editingWorkout =
    state.workouts.find((w) => w.id === editingWorkoutId) ?? null;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 text-slate-900">
      <header className="sticky top-0 z-10 backdrop-blur bg-white/70 border-b">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-3">
          <Dumbbell className="h-6 w-6" />
          <h1 className="text-xl font-semibold">Gym Notebook</h1>
          <Badge variant="secondary" className="ml-2">
            Personal Tracker
          </Badge>
          <div className="ml-auto flex items-center gap-2">
            <UnitToggle
              unit={unit}
              onToggle={() =>
                setState((s) => ({ ...s, unit: s.unit === "kg" ? "lb" : "kg" }))
              }
            />
            <Button variant="secondary" size="sm" onClick={addWorkout}>
              <Plus className="h-4 w-4 mr-1" /> New workout
            </Button>
            <Button variant="outline" size="sm" onClick={exportJSON}>
              <Download className="h-4 w-4 mr-1" /> Export JSON
            </Button>
            <Button variant="outline" size="sm" onClick={exportCSV}>
              <Download className="h-4 w-4 mr-1" /> Export CSV
            </Button>
            <label className="inline-flex items-center gap-2 px-3 py-2 border rounded-md cursor-pointer bg-white hover:bg-slate-50 text-sm">
              <Upload className="h-4 w-4" /> Import JSON
              <input
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => importJSON(e.target.files?.[0])}
              />
            </label>
            <Button variant="destructive" size="sm" onClick={resetAll}>
              <Trash2 className="h-4 w-4 mr-1" /> Reset
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid grid-cols-4 w-full">
            <TabsTrigger value="workout">
              <Edit3 className="h-4 w-4 mr-1" />Workout
            </TabsTrigger>
            <TabsTrigger value="logbook">
              <Calendar className="h-4 w-4 mr-1" />Logbook
            </TabsTrigger>
            <TabsTrigger value="body">
              <Scale className="h-4 w-4 mr-1" />Bodyweight
            </TabsTrigger>
            <TabsTrigger value="analytics">
              <BarChart3 className="h-4 w-4 mr-1" />Analytics
            </TabsTrigger>
          </TabsList>

          <TabsContent value="workout" className="mt-4">
            <div className="grid md:grid-cols-2 gap-4">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    <span>Editor</span>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" onClick={seedDemo}>
                        <DatabaseZap className="h-4 w-4 mr-1" /> Demo data
                      </Button>
                    </div>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {editingWorkout ? (
                    <WorkoutEditor
                      unit={unit}
                      toDisplay={toDisplay}
                      fromDisplay={fromDisplay}
                      workout={editingWorkout}
                      onChange={upsertWorkout}
                      onDelete={() => deleteWorkout(editingWorkout.id)}
                    />
                  ) : (
                    <div className="text-sm text-slate-600">
                      No workout selected. Create one with {" "}
                      <span className="font-semibold">New workout</span> or pick from the
                      Logbook.
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Today & quick stats</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-3">
                    <Stat label="Workouts" value={totals.workouts} />
                    <Stat label="Exercises" value={totals.exercises} />
                    <Stat label="Sets" value={totals.sets} />
                    <Stat
                      label={`Volume (${unit})`}
                      value={formatNumber(unit === "kg" ? totals.volumeKg : kgToLb(totals.volumeKg))}
                    />
                  </div>
                  <div className="mt-4">
                    <h4 className="text-sm font-semibold mb-2">Weekly volume</h4>
                    <div className="h-44">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={weeklyVolume.map((w) => ({
                            week: w.week.slice(5),
                            volume: unit === "kg" ? w.volumeKg : kgToLb(w.volumeKg),
                          }))}
                        >
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="week" tick={{ fontSize: 12 }} />
                          <YAxis tick={{ fontSize: 12 }} />
                          <Tooltip />
                          <Legend />
                          <Bar dataKey="volume" name={`Volume (${unit})`} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="logbook" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle>Logbook</CardTitle>
              </CardHeader>
              <CardContent>
                {workoutsSorted.length === 0 ? (
                  <EmptyState onCreate={addWorkout} />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left border-b bg-slate-50">
                          <th className="py-2 px-2">Date</th>
                          <th className="py-2 px-2">Title</th>
                          <th className="py-2 px-2">Exercises</th>
                          <th className="py-2 px-2">Sets</th>
                          <th className="py-2 px-2">Volume ({unit})</th>
                          <th className="py-2 px-2">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {workoutsSorted.map((w) => {
                          const sums = summarizeWorkout(w);
                          return (
                            <tr key={w.id} className="border-b hover:bg-slate-50">
                              <td className="py-2 px-2 whitespace-nowrap">{fmtDate(w.date)}</td>
                              <td className="py-2 px-2">{w.title || "—"}</td>
                              <td className="py-2 px-2">{sums.exercises}</td>
                              <td className="py-2 px-2">{sums.sets}</td>
                              <td className="py-2 px-2">
                                {formatNumber(unit === "kg" ? sums.volumeKg : kgToLb(sums.volumeKg))}
                              </td>
                              <td className="py-2 px-2">
                                <div className="flex items-center gap-2">
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => {
                                      setEditingWorkoutId(w.id);
                                      setActiveTab("workout");
                                    }}
                                  >
                                    Edit
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="destructive"
                                    onClick={() => deleteWorkout(w.id)}
                                  >
                                    Delete
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="body" className="mt-4">
            <div className="grid md:grid-cols-2 gap-4">
              <Card>
                <CardHeader>
                  <CardTitle>Log bodyweight</CardTitle>
                </CardHeader>
                <CardContent>
                  <BodyweightForm unit={unit} onAdd={addBodyweight} />

                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left border-b bg-slate-50">
                          <th className="py-2 px-2">Date</th>
                          <th className="py-2 px-2">Weight ({unit})</th>
                          <th className="py-2 px-2">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...state.bodyweight]
                          .sort((a, b) => a.date.localeCompare(b.date))
                          .map((b) => (
                            <tr key={b.id} className="border-b hover:bg-slate-50">
                              <td className="py-2 px-2">{fmtDate(b.date)}</td>
                              <td className="py-2 px-2">{toDisplay(b.weightKg)}</td>
                              <td className="py-2 px-2">
                                <Button size="sm" variant="destructive" onClick={() => deleteBodyweight(b.id)}>
                                  Delete
                                </Button>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Trend</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={bodyweightSeries.map((x) => ({
                          date: x.date.slice(5),
                          weight: unit === "kg" ? x.weightKg : kgToLb(x.weightKg),
                          ma7:
                            x.ma7Kg == null
                              ? null
                              : unit === "kg"
                              ? x.ma7Kg
                              : kgToLb(x.ma7Kg),
                        }))}
                      >
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} />
                        <Tooltip />
                        <Legend />
                        <Line type="monotone" dataKey="weight" name={`Weight (${unit})`} dot={false} />
                        <Line type="monotone" dataKey="ma7" name="7-day MA" strokeDasharray="5 5" dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="analytics" className="mt-4">
            <div className="grid md:grid-cols-2 gap-4">
              <Card>
                <CardHeader>
                  <CardTitle>Personal Records (1RM est.)</CardTitle>
                </CardHeader>
                <CardContent>
                  {Object.keys(prMap).length === 0 ? (
                    <div className="text-sm text-slate-600">Log some sets to see PRs.</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left border-b bg-slate-50">
                            <th className="py-2 px-2">Exercise</th>
                            <th className="py-2 px-2">Best 1RM ({unit})</th>
                            <th className="py-2 px-2">Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {Object.entries(prMap).map(([name, pr]) => (
                            <tr key={name} className="border-b hover:bg-slate-50">
                              <td className="py-2 px-2">{name}</td>
                              <td className="py-2 px-2">
                                {unit === "kg" ? pr.best1RMkg : kgToLb(pr.best1RMkg)}
                              </td>
                              <td className="py-2 px-2">{fmtDate(pr.date)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Top Exercises by Sets</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={topExercisesBySets(state.workouts).slice(0, 8)}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="sets" name="Sets" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </main>

      <footer className="py-8 text-center text-xs text-slate-500">
        Built for you — stores data locally in your browser. Export often for backup.
      </footer>
    </div>
  );
}

function UnitToggle({ unit, onToggle }: { unit: Unit; onToggle: () => void }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <Label htmlFor="unitToggle" className="text-xs">
        kg / lb
      </Label>
      <Switch id="unitToggle" checked={unit === "lb"} onCheckedChange={onToggle} />
      <span className="w-6 text-center font-mono">{unit}</span>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl border p-3 bg-white shadow-sm">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-xl font-semibold">{value}</div>
    </div>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <Dumbbell className="h-8 w-8 text-slate-400" />
      <p className="mt-2 text-sm text-slate-600">No workouts yet</p>
      <Button className="mt-3" onClick={onCreate}>
        <Plus className="h-4 w-4 mr-1" />Create your first workout
      </Button>
    </div>
  );
}

interface WorkoutEditorProps {
  unit: Unit;
  toDisplay: (kg: number) => number;
  fromDisplay: (value: number) => number;
  workout: Workout;
  onChange: (workout: Workout) => void;
  onDelete: () => void;
}

function WorkoutEditor({ unit, toDisplay, fromDisplay, workout, onChange, onDelete }: WorkoutEditorProps) {
  const [w, setW] = useState<Workout>(workout);
  useEffect(() => setW(workout), [workout?.id]);

  const update = (patch: Partial<Workout>) => {
    const next = { ...w, ...patch };
    setW(next);
    onChange(next);
  };

  const addExercise = (name = "New Exercise") => {
    update({
      exercises: [...w.exercises, { id: uid(), name, sets: [] }],
    });
  };

  const updateExercise = (id: string, patch: Partial<Exercise>) => {
    update({
      exercises: w.exercises.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    });
  };

  const deleteExercise = (id: string) =>
    update({ exercises: w.exercises.filter((e) => e.id !== id) });

  const addSet = (exId: string) => {
    update({
      exercises: w.exercises.map((e) =>
        e.id === exId
          ? { ...e, sets: [...e.sets, { id: uid(), weightKg: 0, reps: 0 }] }
          : e
      ),
    });
  };

  const updateSet = (exId: string, setId: string, patch: Partial<SetEntry>) => {
    update({
      exercises: w.exercises.map((e) =>
        e.id === exId
          ? { ...e, sets: e.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) }
          : e
      ),
    });
  };

  const deleteSet = (exId: string, setId: string) => {
    update({
      exercises: w.exercises.map((e) =>
        e.id === exId ? { ...e, sets: e.sets.filter((s) => s.id !== setId) } : e
      ),
    });
  };

  const totals = summarizeWorkout(w);

  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-3 gap-3">
        <div className="space-y-1">
          <Label>Date</Label>
          <Input type="date" value={w.date} onChange={(e) => update({ date: e.target.value })} />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label>Title</Label>
          <Input
            value={w.title}
            onChange={(e) => update({ title: e.target.value })}
            placeholder="Legs / Push / Pull / Full Body"
          />
        </div>
      </div>
      <div className="space-y-1">
        <Label>Notes</Label>
        <Textarea
          rows={3}
          value={w.notes}
          onChange={(e) => update({ notes: e.target.value })}
          placeholder="How did it feel? Cues, tempo, sleep, etc."
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => addExercise("Barbell Back Squat")}>
          + Squat
        </Button>
        <Button size="sm" variant="secondary" onClick={() => addExercise("Barbell Bench Press")}>
          + Bench
        </Button>
        <Button size="sm" variant="secondary" onClick={() => addExercise("Deadlift")}>
          + Deadlift
        </Button>
        <Dialog>
          <DialogTrigger asChild>
            <Button size="sm" variant="outline">
              <Plus className="h-4 w-4 mr-1" /> Add exercise
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add exercise</DialogTitle>
            </DialogHeader>
            <ExercisePicker
              onPick={(name) => {
                addExercise(name);
              }}
            />
            <DialogFooter>
              <Button onClick={() => addExercise("New Exercise")}>Add blank</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="space-y-3">
        {w.exercises.length === 0 && (
          <div className="text-sm text-slate-600">No exercises yet. Add one above.</div>
        )}
        {w.exercises.map((ex, idx) => (
          <div key={ex.id} className="rounded-2xl border bg-white shadow-sm">
            <div className="flex items-center justify-between p-3 border-b">
              <div className="flex items-center gap-2">
                <Badge variant="secondary">{idx + 1}</Badge>
                <Input
                  value={ex.name}
                  onChange={(e) => updateExercise(ex.id, { name: e.target.value })}
                  className="font-medium"
                />
              </div>
              <Button variant="ghost" size="icon" onClick={() => deleteExercise(ex.id)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>

            <div className="p-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left bg-slate-50">
                    <th className="py-2 px-2">#</th>
                    <th className="py-2 px-2">Weight ({unit})</th>
                    <th className="py-2 px-2">Reps</th>
                    <th className="py-2 px-2">RPE</th>
                    <th className="py-2 px-2">1RM est. ({unit})</th>
                    <th className="py-2 px-2">Notes</th>
                    <th className="py-2 px-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {ex.sets.map((s, i) => {
                    const est = estimate1RM(s.weightKg, Number(s.reps ?? 0));
                    return (
                      <tr key={s.id} className="border-b">
                        <td className="py-1 px-2 w-10 text-slate-500">{i + 1}</td>
                        <td className="py-1 px-2 w-32">
                          <Input
                            type="number"
                            value={toDisplay(s.weightKg)}
                            onChange={(e) =>
                              updateSet(ex.id, s.id, {
                                weightKg: fromDisplay(Number(e.target.value)),
                              })
                            }
                          />
                        </td>
                        <td className="py-1 px-2 w-24">
                          <Input
                            type="number"
                            value={s.reps}
                            onChange={(e) =>
                              updateSet(ex.id, s.id, { reps: Number(e.target.value) })
                            }
                          />
                        </td>
                        <td className="py-1 px-2 w-24">
                          <Input
                            type="number"
                            value={s.rpe ?? ""}
                            placeholder="@9"
                            onChange={(e) =>
                              updateSet(ex.id, s.id, {
                                rpe:
                                  e.target.value === ""
                                    ? undefined
                                    : Number(e.target.value),
                              })
                            }
                          />
                        </td>
                        <td className="py-1 px-2 w-28 text-slate-700">
                          {unit === "kg" ? est : kgToLb(est)}
                        </td>
                        <td className="py-1 px-2">
                          <Input
                            value={s.notes ?? ""}
                            onChange={(e) => updateSet(ex.id, s.id, { notes: e.target.value })}
                          />
                        </td>
                        <td className="py-1 px-2 w-24">
                          <Button size="icon" variant="ghost" onClick={() => deleteSet(ex.id, s.id)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="pt-2">
                <Button size="sm" variant="secondary" onClick={() => addSet(ex.id)}>
                  <Plus className="h-4 w-4 mr-1" /> Add set
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-3">
        <Stat label="Exercises" value={totals.exercises} />
        <Stat label="Sets" value={totals.sets} />
        <Stat
          label={`Volume (${unit})`}
          value={formatNumber(unit === "kg" ? totals.volumeKg : kgToLb(totals.volumeKg))}
        />
        <Stat
          label="Max 1RM (any)"
          value={(() => {
            const best = bestOverallPR(computePRs([w]));
            return best
              ? `${best.name}: ${unit === "kg" ? best.best1RMkg : kgToLb(best.best1RMkg)}`
              : "—";
          })()}
        />
      </div>

      <div className="flex flex-wrap gap-2 pt-2">
        <Button onClick={() => onChange(w)}>
          <Save className="h-4 w-4 mr-1" />Save
        </Button>
        <Button variant="destructive" onClick={onDelete}>
          <Trash2 className="h-4 w-4 mr-1" />Delete workout
        </Button>
      </div>
    </div>
  );
}

function ExercisePicker({ onPick }: { onPick: (name: string) => void }) {
  const [query, setQuery] = useState("");
  const list = COMMON_EXERCISES.filter((n) =>
    n.toLowerCase().includes(query.toLowerCase())
  );
  return (
    <div className="space-y-3">
      <Input
        placeholder="Search exercise…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="grid grid-cols-2 gap-2 max-h-60 overflow-auto">
        {list.map((name) => (
          <Button key={name} variant="secondary" onClick={() => onPick(name)}>
            {name}
          </Button>
        ))}
      </div>
    </div>
  );
}

function BodyweightForm({
  unit,
  onAdd,
}: {
  unit: Unit;
  onAdd: (date: string, weight: number) => void;
}) {
  const [date, setDate] = useState(todayISO());
  const [weight, setWeight] = useState("");
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div className="space-y-1">
        <Label>Date</Label>
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label>Weight ({unit})</Label>
        <Input
          type="number"
          placeholder={`e.g. ${unit === "kg" ? "80" : "176"}`}
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
        />
      </div>
      <div className="flex items-end">
        <Button
          className="w-full"
          onClick={() => {
            if (weight !== "") {
              onAdd(date, Number(weight));
              setWeight("");
            }
          }}
        >
          Add
        </Button>
      </div>
    </div>
  );
}

function summarizeWorkout(w: Workout) {
  const exercises = w.exercises.length;
  const sets = w.exercises.reduce((acc, e) => acc + e.sets.length, 0);
  const volumeKg = w.exercises.reduce(
    (acc, e) =>
      acc +
      e.sets.reduce(
        (sacc, s) => sacc + Number(s.weightKg || 0) * Number(s.reps || 0),
        0
      ),
    0
  );
  return { exercises, sets, volumeKg };
}

function summarizeTotals(workouts: Workout[]) {
  const workoutsCount = workouts.length;
  const exercises = workouts.reduce((acc, w) => acc + w.exercises.length, 0);
  const sets = workouts.reduce(
    (acc, w) => acc + w.exercises.reduce((sacc, e) => sacc + e.sets.length, 0),
    0
  );
  const volumeKg = workouts.reduce((acc, w) => acc + summarizeWorkout(w).volumeKg, 0);
  return { workouts: workoutsCount, exercises, sets, volumeKg };
}

function computePRs(workouts: Workout[]) {
  const map: Record<string, { best1RMkg: number; date: string }> = {};
  for (const w of workouts) {
    for (const e of w.exercises) {
      for (const s of e.sets) {
        const est = estimate1RM(Number(s.weightKg || 0), Number(s.reps || 0));
        if (!map[e.name] || est > map[e.name].best1RMkg) {
          map[e.name] = { best1RMkg: est, date: w.date };
        }
      }
    }
  }
  return map;
}

function bestOverallPR(prMap: Record<string, { best1RMkg: number; date: string }>) {
  let best: { name: string; best1RMkg: number; date: string } | null = null;
  for (const [name, pr] of Object.entries(prMap)) {
    if (!best || pr.best1RMkg > best.best1RMkg) best = { name, ...pr };
  }
  return best;
}

function computeWeeklyVolume(workouts: Workout[]) {
  const weeks: Record<string, number> = {};
  for (const w of workouts) {
    const wk = startOfWeek(w.date);
    weeks[wk] = (weeks[wk] ?? 0) + summarizeWorkout(w).volumeKg;
  }
  return Object.entries(weeks)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([week, volumeKg]) => ({ week, volumeKg }));
}

function topExercisesBySets(workouts: Workout[]) {
  const map: Record<string, number> = {};
  for (const w of workouts) {
    for (const e of w.exercises) {
      map[e.name] = (map[e.name] ?? 0) + e.sets.length;
    }
  }
  return Object.entries(map)
    .map(([name, sets]) => ({ name, sets }))
    .sort((a, b) => b.sets - a.sets);
}

function withMovingAverage(body: BodyweightEntry[]) {
  const sorted = [...body].sort((a, b) => a.date.localeCompare(b.date));
  const out: Array<{ date: string; weightKg: number; ma7Kg: number | null }> = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const slice = sorted.slice(Math.max(0, i - 6), i + 1);
    const avg = slice.reduce((acc, x) => acc + x.weightKg, 0) / slice.length;
    out.push({
      date: sorted[i].date,
      weightKg: sorted[i].weightKg,
      ma7Kg: Number.isFinite(avg) ? Math.round(avg * 10) / 10 : null,
    });
  }
  return out;
}

function workoutsToCSV(workouts: Workout[]) {
  const header = [
    "workout_id",
    "date",
    "title",
    "exercise_id",
    "exercise_name",
    "set_id",
    "weight_kg",
    "reps",
    "rpe",
    "notes",
  ].join(",");
  const rows: string[] = [];
  for (const w of workouts) {
    for (const e of w.exercises) {
      for (const s of e.sets) {
        rows.push(
          [
            w.id,
            w.date,
            quoteCSV(w.title || ""),
            e.id,
            quoteCSV(e.name || ""),
            s.id,
            String(s.weightKg ?? ""),
            String(s.reps ?? ""),
            String(s.rpe ?? ""),
            quoteCSV(s.notes || ""),
          ].join(",")
        );
      }
    }
  }
  return [header, ...rows].join("\n");
}

function quoteCSV(v: unknown) {
  if (v == null) return "";
  const s = String(v);
  if (s.includes(",") || s.includes("\n") || s.includes("\"")) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function downloadFile(filename: string, text: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function formatNumber(n: number) {
  return new Intl.NumberFormat().format(Math.round(n));
}

function makeDemoData(): State {
  const w1: Workout = {
    id: uid(),
    date: new Date(Date.now() - 6 * 24 * 3600 * 1000).toISOString().slice(0, 10),
    title: "Push",
    notes: "Solid session",
    exercises: [
      {
        id: uid(),
        name: "Barbell Bench Press",
        sets: [
          { id: uid(), weightKg: 80, reps: 6, rpe: 8 },
          { id: uid(), weightKg: 80, reps: 6, rpe: 8.5 },
          { id: uid(), weightKg: 80, reps: 6, rpe: 9 },
        ],
      },
      {
        id: uid(),
        name: "Overhead Press",
        sets: [
          { id: uid(), weightKg: 45, reps: 8 },
          { id: uid(), weightKg: 45, reps: 8 },
        ],
      },
    ],
  };
  const w2: Workout = {
    id: uid(),
    date: new Date(Date.now() - 4 * 24 * 3600 * 1000).toISOString().slice(0, 10),
    title: "Pull",
    notes: "Back day",
    exercises: [
      {
        id: uid(),
        name: "Deadlift",
        sets: [
          { id: uid(), weightKg: 120, reps: 5 },
          { id: uid(), weightKg: 120, reps: 5 },
        ],
      },
      {
        id: uid(),
        name: "Pull-up",
        sets: [
          { id: uid(), weightKg: 0, reps: 10 },
          { id: uid(), weightKg: 0, reps: 9 },
        ],
      },
    ],
  };
  const w3: Workout = {
    id: uid(),
    date: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString().slice(0, 10),
    title: "Legs",
    notes: "",
    exercises: [
      {
        id: uid(),
        name: "Barbell Back Squat",
        sets: [
          { id: uid(), weightKg: 100, reps: 5 },
          { id: uid(), weightKg: 100, reps: 5 },
          { id: uid(), weightKg: 100, reps: 5 },
        ],
      },
      {
        id: uid(),
        name: "Leg Press",
        sets: [
          { id: uid(), weightKg: 160, reps: 12 },
          { id: uid(), weightKg: 160, reps: 12 },
        ],
      },
    ],
  };
  const body: BodyweightEntry[] = [
    {
      id: uid(),
      date: new Date(Date.now() - 9 * 24 * 3600 * 1000).toISOString().slice(0, 10),
      weightKg: 82.2,
    },
    {
      id: uid(),
      date: new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString().slice(0, 10),
      weightKg: 82.0,
    },
    {
      id: uid(),
      date: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString().slice(0, 10),
      weightKg: 81.8,
    },
    {
      id: uid(),
      date: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString().slice(0, 10),
      weightKg: 81.9,
    },
    {
      id: uid(),
      date: new Date(Date.now() - 1 * 24 * 3600 * 1000).toISOString().slice(0, 10),
      weightKg: 81.6,
    },
  ];
  return { unit: "kg", workouts: [w3, w2, w1], bodyweight: body };
}
