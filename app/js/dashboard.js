import { getAuthUserName } from "./session.js";

export function initDashboard() {
  $("#inicio-name").text(getAuthUserName());
  const features = $("#inicio-features").empty();
  $("#login-view .feature-card").each(function () {
    const card = $(this).clone();
    card.removeClass("feature-card").addClass("inicio-feature dx-card dx-theme-background-color dx-theme-text-color");
    card.find(".feature-icon").removeClass("feature-icon").addClass("inicio-feature-icon dx-theme-accent-as-text-color");
    features.append(card);
  });
}
