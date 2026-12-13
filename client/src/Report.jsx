import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { motion } from "framer-motion";
export default function Report({ data }) {
  return (
    <>
      <div className="cards">
        {["count", "attended"].map((key) => (
          <motion.article
            key={key}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className="pad"
          >
            <small>
              {key === "count" ? "Confirmed" : "Attended"} · this page
            </small>
            <h2>{data.events.reduce((a, c) => a + c[key], 0)}</h2>
          </motion.article>
        ))}
      </div>
      {["categories", "trends"].map((k) => (
        <div className="panel" key={k}>
          <h3>
            {k === "categories"
              ? "Popular categories"
              : "Monthly registrations"}
          </h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={data[k]}>
              <XAxis dataKey="_id" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="count" fill="#9168ee" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ))}
    </>
  );
}
