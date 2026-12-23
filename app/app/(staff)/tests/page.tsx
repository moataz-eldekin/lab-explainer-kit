import { connection } from "next/server";
import { PageHeading } from "@/components/ui/Card";
import { requirePageUser } from "@/lib/auth";
import { catalog, critical } from "@/lib/catalog";

/** The sample test list (what each test measures, in our own words, with a MedlinePlus link) and the sample critical limits. */
export default async function TestsPage() {
  await connection();
  await requirePageUser();
  const c = catalog();
  const k = critical();
  const order = Object.keys(c.groups);
  const tests = Object.entries(c.tests).sort((a, b) => order.indexOf(a[1].group) - order.indexOf(b[1].group));
  return (
    <div className="flex flex-col">
      <section className="mx-auto w-full max-w-[1200px] px-6 pt-10 pb-12">
        <PageHeading before="The sample" highlight="tests">
          The tests the letter explains, and the sample critical limits. Both live in config/ as JSON: change them to match your lab. Each line about what a test measures is written for this kit in
          plain words.
        </PageHeading>
      </section>
      <section className="bg-cream">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-6 py-12">
          <div className="flex flex-col gap-3 rounded-[16px] border border-ink bg-paper p-6 md:p-8">
            <h2 className="text-[20px] font-medium">Critical limits (samples: set your own lab&apos;s list)</h2>
            <p className="text-[14px] text-graphite">{k.note}</p>
            <table className="w-full text-left text-[14px]">
              <thead className="border-b border-fog text-graphite">
                <tr>
                  <th className="py-2 pr-4 font-normal">Test</th>
                  <th className="py-2 pr-4 font-normal">Critical at or below</th>
                  <th className="py-2 pr-4 font-normal">Critical at or above</th>
                  <th className="py-2 font-normal">Unit</th>
                </tr>
              </thead>
              <tbody>
                {k.limits.map((l) => (
                  <tr key={`${l.test}-${l.unit}`} className="border-b border-fog last:border-0">
                    <td className="py-2 pr-4">{c.tests[l.test]?.name ?? l.test}</td>
                    <td className="py-2 pr-4">{l.below ?? ""}</td>
                    <td className="py-2 pr-4">{l.above ?? ""}</td>
                    <td className="py-2">{l.unit || "no unit"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-3 rounded-[16px] border border-fog bg-paper p-6 md:p-8">
            <h2 className="text-[20px] font-medium">Tests the letter explains · {tests.length}</h2>
            <p className="text-[14px] text-graphite">
              Source: MedlinePlus, National Library of Medicine. The links go to medlineplus.gov. The lines are in our own words, not copied. Not endorsed by NLM or MedlinePlus. Samples, not medical
              advice. A test that is not on this list always gets Needs a look: the app calls a result In range only when it knows every word on the row. Add your lab&apos;s tests here.
            </p>
            <ul className="flex flex-col divide-y divide-fog">
              {tests.map(([key, t]) => (
                <li key={key} className="flex flex-col gap-0.5 py-3 md:flex-row md:gap-6">
                  <span className="w-[260px] shrink-0">
                    <span className="font-medium">{t.name}</span> <span className="text-[13px] text-graphite">· {c.groups[t.group]}</span>
                  </span>
                  <span className="flex-1 text-[14px]">
                    {t.measures}{" "}
                    <a href={t.link} target="_blank" rel="noreferrer" className="underline">
                      MedlinePlus
                    </a>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
