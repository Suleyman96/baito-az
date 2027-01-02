import { useSide } from "@/auth/side";
import { EmployerHome } from "@/home/employer-home";
import { SeekerHome } from "@/home/seeker-home";

export default function HomeScreen() {
  return useSide() === "EMPLOYER" ? <EmployerHome /> : <SeekerHome />;
}
